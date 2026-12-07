// Il modulo Stato fatture (dalla 0.50.0, specifica 0.50.0 §6, con i
// chiarimenti dello sviluppo confermati il 03/12/2026: richiesta dal link
// diretto, nomi più Segreteria e Contabilità solo lì).
//
// Il flow finto risponde con la funzione VERA (funzioni/src/stato-fatture.js)
// su una tabella dei telefoni in memoria e sulla lista finta di 6.000 righe
// inventate (funzioni/collaudi/lista-finta.js), che fa la soglia delle 5.000
// come SharePoint. Le chiavi dei telefoni sono quelle vere di WebCrypto dei
// browser del collaudo; nessuna chiave su disco.
//
// Telefoni: P (Paolo, mai chiesto), F (Francesco, amministratore), A
// (Maurizio), G (Giovanni), S (Segreteria, browser del PC a 1280×800).
//
// PREVISIONE, scritta prima di girarlo:
//  §6.1  P: home con 3 tessere e nessuna «Stato fatture», nelle impostazioni
//        solo «Chiedi l'accesso» (dalla 0.56.0), 0 richieste alla funzione all'avvio, nessuna chiave creata; dal
//        link vede «chiedi l'accesso»; dopo la richiesta `cerca` dà
//        `non_abilitato` (403) e la tessera non c'è;
//  §6.2  A chiede (QR e codice a video), F inquadra il QR dello schermo di A
//        (letto dai PIXEL col lettore indipendente collaudi/qr-lettore.js) e
//        abilita: A ha la tessera, cerca MNG → 50 righe, «Altre» → 100, «Lista
//        aggiornata il 02/12/2026 21:00», totale in euro; F revoca (due tocchi):
//        A cerca → frase «non è abilitato», la tessera sparisce;
//  §6.3  G, abilitato ma non amministratore: `abilita`, `revoca`,
//        `elenco-telefoni` → `non_amministratore`; G non ha la voce nelle
//        impostazioni, F sì;
//  §6.4  dal browser di A: firma alterata 401 `firma_non_valida`, istante di 3
//        minuti fa 401 `istante_fuori_finestra`, nonce ripetuto 401
//        `nonce_ripetuto`; orologio di A avanti di 3 minuti → la frase dell'ora;
//  §6.5  la chiave privata di A: `extractable` falso, exportKey pkcs8, jwk e
//        raw falliscono, la firma funziona;
//  §6.6  dopo le ricerche: 0 risposte di stato-fatture nelle cache, 0
//        «Fornitore di prova» in IndexedDB e in localStorage;
//  §6.7  ogni lettura della lista con `$top=50`, nessuna sopra la soglia;
//  §6.8  lista senza `Totale`: la frase «è cambiata e non si legge più» e nel
//        registro «campi mancanti nella lista StatoFatture: Totale»;
//  §6.9  a 390×844 e 360×800: QR letto dai pixel, moduli di almeno 3 px,
//        bersagli ≥ 44×44, nessuno scorrimento orizzontale, 0 errori console;
//  in più: senza rete e col server spento «Serve la connessione.» e niente di
//  più; ogni esito della funzione ha la sua frase; la stringa firmata è uguale
//  nell'app e nelle funzioni; S dal PC chiede senza passare dal benvenuto, col
//  nome «Segreteria».
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');
const { leggiQr } = require('./qr-lettore');
const { SCANSIONE_TESTI, SCANSIONE_ZONE, SCANSIONE_DISTANZE } = require('./scansioni');

const TOKEN = 'LLI-SEGN-collaudo-0500';
// Il codice della richiesta, scritto qui a mano e confrontato più sotto con le
// due copie (funzioni e app): senza 0/O, 1/I/L, 8/B (revisione del Designer).
const CODICE_RE = /^[ACDEFGHJKMNPQRSTUVWXYZ2345679]{6}$/;

// Contrasto WCAG fra due colori `rgb(…)` letti dal browser.
function contrasto(a, b) {
  const lum = c => {
    const [r, g, bl] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(v => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
const DESCRIZIONE = 'Estratto dal controllo fatture, non è la fonte. Stato dei pagamenti letto da Matrix il 02/12/2026 16:08; lista aggiornata il 02/12/2026 21:00. Per correzioni: ufficio di prova.';
const CARTELLA = path.join(__dirname, 'materiale', 'schermate0500');

// Un BarcodeDetector finto: «vede» il testo che il collaudo mette in
// window.__qrDaLeggere (quello letto dai pixel dello schermo dell'altro).
function lettoreFinto() {
  window.__qrDaLeggere = '';
  window.BarcodeDetector = class {
    static async getSupportedFormats() { return ['qr_code']; }
    async detect() { return window.__qrDaLeggere ? [{ rawValue: window.__qrDaLeggere }] : []; }
  };
}

async function apri(browser, app, flow, { autore = '', opzioni = {}, lettore = false } = {}) {
  const t = await nuovoTelefono(browser, opzioni);
  if (lettore) await t.contesto.addInitScript(lettoreFinto);
  await t.pagina.goto(app.indirizzo + '/index.html');
  await t.pagina.evaluate(({ autore: a, segn }) => {
    if (a) localStorage.setItem('llitalia.app', JSON.stringify({ autore: a }));
    localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
  }, { autore, segn: { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN } });
  return t;
}

const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

async function tessere(p, app) {
  await p.goto(app.indirizzo + '/index.html#/home');
  await p.waitForSelector('.griglia-moduli');
  return p.$$eval('.griglia-moduli .tessera', t => t.map(a => a.getAttribute('href')));
}

// Il QR a video, campionato dai pixel dello schermo, e letto.
async function leggiQrDalloSchermo(p) {
  const elemento = await p.$('#sf-qr svg');
  // Al centro dello schermo: la testata fissa non deve finire nell'immagine.
  await elemento.evaluate(e => e.scrollIntoView({ block: 'center' }));
  const png = await elemento.screenshot();
  const vb = await elemento.evaluate(s => s.viewBox.baseVal.width);
  const misura = await elemento.evaluate(s => s.getBoundingClientRect().width);
  const matrice = await p.evaluate(async ({ dati, vb: lato }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${dati}`;
    await img.decode();
    const tela = document.createElement('canvas');
    tela.width = img.width;
    tela.height = img.height;
    const c = tela.getContext('2d');
    c.drawImage(img, 0, 0);
    const pixel = c.getImageData(0, 0, img.width, img.height).data;
    // La griglia si ricava dai PIXEL: il riquadro scuro più esterno dà dove
    // comincia il QR e quanto è largo; il modulo è di 4 unità del viewBox
    // (cellSize 4). Così il margine non si presume dal codice: si misura.
    const scala = img.width / lato;
    const cella = 4 * scala;
    const scuro = (x, y) => { const i = (y * img.width + x) * 4; return (pixel[i] + pixel[i + 1] + pixel[i + 2]) / 3 < 128; };
    let sx = img.width, sy = img.height, ex = -1, ey = -1;
    for (let y = 0; y < img.height; y += 1) for (let x = 0; x < img.width; x += 1) if (scuro(x, y)) { sx = Math.min(sx, x); sy = Math.min(sy, y); ex = Math.max(ex, x); ey = Math.max(ey, y); }
    const n = Math.round((ex - sx + 1) / cella);
    const margini = [sx, sy, img.width - 1 - ex, img.height - 1 - ey].map(v => v / cella);
    const righe = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, k) => scuro(Math.floor(sx + (k + 0.5) * cella), Math.floor(sy + (r + 0.5) * cella))));
    return { righe, margini };
  }, { dati: png.toString('base64'), vb });
  const pxModulo = (misura / vb) * 4;
  return { ...leggiQr(matrice.righe), pxModulo, margineModuli: Math.min(...matrice.margini) };
}

// Misure da telefono e schermate, alle due misure.
// Le zone da toccare: almeno 56 px (regola fissa del Designer, «Regole che non
// si toccano»; la 0.49.0 si è fermata per questo). La regola si misura sui
// comandi del modulo (`ambito`); nelle pagine della shell (home, ⚙) solo sulla
// parte dello Stato fatture, perché i comandi della shell non sono di questo
// rilascio. Tutto il resto della vista deve comunque stare sopra i 44.
const TOCCO = 56;

// Dalla 0.51.0 i risultati e la ricerca sono due stati della stessa pagina: dai
// risultati si torna al modulo toccando un'etichetta della fascia (capitolo
// «App di cantiere», «Stato fatture, risultati (B)»). Se il modulo c'è già, non
// fa niente.
async function tornaAllaRicerca(pagina, campo = 'cantiere') {
  if (await pagina.$('#sf-cerca')) return;
  await pagina.click(`.sf-etichetta[data-campo="${campo}"]`);
  await pagina.waitForSelector('#sf-cerca', { timeout: 20000 });
}
async function misura(registro, p, nome, { ambito = '#vista' } = {}) {
  for (const [w, h] of [[390, 844], [360, 800]]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(300);
    const m = await p.evaluate(([amb, tocco, larghezza]) => {
      const comandi = radice => [...document.querySelectorAll(['button', 'a.btn', 'select', 'input', 'summary'].map(s => `${radice} ${s}`).join(', '))]
        .filter(e => e.offsetParent !== null || e.tagName === 'SUMMARY')
        .map(e => { const r = e.getBoundingClientRect(); return { t: (e.id || e.textContent.trim()).slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) }; });
      const piccoli = comandi('#vista').filter(x => x.w < 44 || x.h < 44);
      const sotto56 = amb ? comandi(amb).filter(x => x.w < tocco || x.h < tocco) : [];
      const contati = amb ? comandi(amb).length : 0;
      // Con lo schermo da telefono emulato la finestra si allarga da sola a ciò
      // che sborda: si confronta con la larghezza chiesta, non con innerWidth
      // (corretto nella 0.51.0: prima uno sbordo non si vedeva).
      return { piccoli, sotto56, contati, largo: Math.max(document.documentElement.scrollWidth, window.innerWidth) - larghezza };
    }, [ambito, TOCCO, w]);
    registro.controlla(`${nome} a ${w}×${h}: bersagli di tocco ≥ 44×44 px`, m.piccoli.length === 0, JSON.stringify(m.piccoli));
    if (ambito) registro.controlla(`${nome} a ${w}×${h}: i ${m.contati} comandi dello Stato fatture ≥ ${TOCCO}×${TOCCO} px`, m.contati > 0 && m.sotto56.length === 0, JSON.stringify(m.sotto56));
    registro.controlla(`${nome} a ${w}×${h}: nessuno scorrimento orizzontale`, m.largo <= 0, `${m.largo} px in più`);
    // Dalla 0.51.1 le pagine dello Stato fatture si guardano come le altre
    // schermate (collaudo 44), nei due temi: contrasti, testi ≥ 14 px, zone da
    // 56 px, 8 px fra due cose da toccare.
    for (const tema of ['chiaro', 'scuro']) {
      await p.evaluate(t => window.temaApp.imposta(t), tema);
      await p.waitForTimeout(150);
      const tx = await p.evaluate(SCANSIONE_TESTI);
      const zn = await p.evaluate(SCANSIONE_ZONE);
      const di = await p.evaluate(SCANSIONE_DISTANZE);
      const largo = await p.evaluate(l => Math.max(document.documentElement.scrollWidth, window.innerWidth) - l, w);
      await p.evaluate(() => window.scrollTo(0, 0));
      const dove = `${nome} a ${w}×${h}, tema ${tema}`;
      registro.controlla(`${dove}: ogni testo (${tx.misurati}) ≥ 4,5:1 (3:1 se grande)`, tx.misurati > 0 && tx.guasti.length === 0, tx.guasti.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.rapporto}`).join(' | '));
      registro.controlla(`${dove}: nessun testo sotto i 14 px`, tx.piccoli.length === 0, tx.piccoli.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.px}`).join(' | '));
      registro.controlla(`${dove}: ogni comando (${zn.contati}) ha la zona da toccare ≥ 56 px`, zn.contati > 0 && zn.piccoli.length === 0, zn.piccoli.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.w}×${g.h}`).join(' | '));
      registro.controlla(`${dove}: due cose da toccare vicine stanno a ≥ 8 px (${di.coppie} coppie)`, di.strette.length === 0, di.strette.slice(0, 5).map(s => `${s.a} e ${s.b} a ${s.px} px`).join(' | '));
      registro.controlla(`${dove}: nessuno scorrimento orizzontale`, largo <= 0, `${largo} px in più`);
    }
    await p.evaluate(() => window.temaApp.imposta('chiaro'));
    const cartella = path.join(CARTELLA, `${w}x${h}`);
    fs.mkdirSync(cartella, { recursive: true });
    // Pagina intera solo se è corta: un elenco di 100 righe si guarda com'è a
    // video, dove si è arrivati.
    const alta = await p.evaluate(() => document.documentElement.scrollHeight);
    // A pagina intera si parte dall'alto: la testata fissa, catturata a pagina
    // scorsa, finirebbe in mezzo all'immagine.
    if (alta <= 2 * h) await p.evaluate(() => window.scrollTo(0, 0));
    await p.screenshot({ path: path.join(cartella, `${nome}.png`), fullPage: alta <= 2 * h });
  }
  await p.setViewportSize({ width: 390, height: 844 });
}

module.exports = {
  nome: 'Stato fatture: telefono chiave, abilitazione col QR, ricerca a pagine, niente copie',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const sfMod = await imp('src/stato-fatture.js');
    const { creaTelefoniInMemoria } = await imp('src/tabelle.js');
    const { creaListaStatoFatture } = await imp('src/lista-stato-fatture.js');
    const { creaListaFinta } = await imp('collaudi/lista-finta.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();

    const finta = creaListaFinta();
    finta.stato.descrizione = DESCRIZIONE;
    const lista = creaListaStatoFatture({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finta.chiama });
    const telefoni = creaTelefoniInMemoria();
    const nonce = sfMod.creaNonceVisti();
    const registroFunzioni = [];
    const accessi = [];
    let amministratori = [];
    const crea = () => sfMod.creaStatoFatture({
      telefoni, lista, token: TOKEN, amministratori, nonce,
      registra: (passo, e) => registroFunzioni.push(`${passo}: ${e && e.message}`),
      accesso: t => accessi.push(t),
    });
    let sf = crea();
    const chiamate = [];
    let ritardoCerca = 0;
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/stato-fatture')) {
        if (ritardoCerca && dati && dati.azione === 'cerca') await new Promise(r => setTimeout(r, ritardoCerca));
        chiamate.push({ azione: dati && dati.azione, impronta: dati && dati.impronta });
        return sf.gestisci(dati);
      }
      return regole.leggi(dati, archivio, { token: TOKEN });
    };
    const tuttiGliErrori = [];
    const conErrori = t => { tuttiGliErrori.push(t.errori); return t; };

    // --- §6.1 P, che non ha mai chiesto ------------------------------------------------
    registro.titolo('§6.1 Un telefono non abilitato non vede niente, e la funzione gli dice 403');
    const P = conErrori(await apri(browser, app, flow, { autore: 'Paolo Sanzarello' }));
    await aiuto.attendiInstallazione(P.pagina);
    const tP = await tessere(P.pagina, app);
    registro.controlla('home di P: 3 tessere, nessuna «Stato fatture»', tP.length === 3 && !tP.includes('#/stato-fatture'), tP.join(' '));
    await P.pagina.goto(app.indirizzo + '/index.html#/impostazioni');
    await P.pagina.waitForSelector('#modulo-impostazioni');
    await P.pagina.waitForTimeout(300);
    // Dalla 0.56.0 (Francesco, 07/12/2026: «Voce in Impostazioni») chi non è abilitato ha la voce per chiedere
    // l'accesso, che non tocca la rete; mai «Telefoni abilitati».
    registro.controlla('impostazioni di P: solo la voce «Chiedi l\'accesso», niente «Telefoni abilitati»', Boolean(await P.pagina.$('#sf-voce-richiesta')) && !/Telefoni abilitati/.test(await testo(P.pagina, '#vista')));
    registro.controlla('all\'avvio di P: 0 richieste alla funzione', chiamate.length === 0, String(chiamate.length));
    const dbP = await P.pagina.evaluate(async () => (await indexedDB.databases()).map(d => d.name));
    registro.controlla('P: nessuna chiave creata (database del dispositivo non aperto per lo Stato fatture)', !dbP.includes('llitalia-dispositivo'), dbP.join(', '));
    await P.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await P.pagina.waitForSelector('#sf-richiesta');
    registro.controlla('dal link P vede «chiedi l\'accesso»', /chiedi l'accesso/i.test(await testo(P.pagina, '#sf-richiesta h2')));
    // Nessun nome scelto in partenza, nemmeno quello dell'app (osservazione 10
    // del Designer), e «Chiedi l'accesso» fermo finché non si sceglie.
    const partenzaP = await P.pagina.evaluate(() => {
      const s = document.querySelector('#sf-nome');
      return { valore: s.value, testo: s.options[s.selectedIndex].text, fermo: document.querySelector('#sf-chiedi').disabled };
    });
    registro.controlla('il nome parte da «Scegli il tuo nome», nessuno scelto, «Chiedi l\'accesso» fermo', partenzaP.valore === '' && partenzaP.testo === 'Scegli il tuo nome' && partenzaP.fermo, JSON.stringify(partenzaP));
    await P.pagina.selectOption('#sf-nome', 'Paolo Sanzarello');
    registro.controlla('scelto il nome, «Chiedi l\'accesso» si accende', !(await P.pagina.$eval('#sf-chiedi', b => b.disabled)));
    await P.pagina.click('#sf-chiedi');
    await P.pagina.waitForSelector('#sf-qr svg', { timeout: 20000 });
    const cercaP = await P.pagina.evaluate(async () => {
      const s = await import('./modules/stato-fatture/servizio.js');
      try { await s.chiama('cerca', { cantiere: 'MNG' }); return 'risposta'; } catch (e) { return `${e.caso} ${e.stato}`; }
    });
    registro.controlla('P in attesa: `cerca` → non_abilitato, HTTP 403', cercaP === 'non_abilitato 403', cercaP);
    const tP2 = await tessere(P.pagina, app);
    registro.controlla('P in attesa: ancora nessuna tessera', !tP2.includes('#/stato-fatture'), tP2.join(' '));

    // --- F, l'amministratore --------------------------------------------------------------
    registro.titolo('Francesco chiede, e il PC 24/7 scrive la sua impronta fra gli amministratori');
    const F = conErrori(await apri(browser, app, flow, { autore: 'Francesco Lando', lettore: true }));
    await aiuto.attendiInstallazione(F.pagina);
    await F.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await F.pagina.waitForSelector('#sf-chiedi');
    await F.pagina.selectOption('#sf-nome', 'Francesco Lando');
    await F.pagina.click('#sf-chiedi');
    await F.pagina.waitForSelector('#sf-qr svg', { timeout: 20000 });
    const impF = (await F.pagina.$eval('#sf-qr', e => e.dataset.contenuto)).split(':')[1];
    registro.controlla('l\'impronta di F è nella tabella, partizione in-attesa', telefoni.righe.has(`in-attesa|${impF}`));
    amministratori = [impF];
    sf = crea();
    await F.pagina.click('#sf-controlla');
    await F.pagina.waitForSelector('#sf-ricerca', { timeout: 20000 });
    registro.controlla('F, amministratore, entra nella ricerca', true);
    await F.pagina.goto(app.indirizzo + '/index.html#/impostazioni');
    await F.pagina.waitForSelector('#sf-voce-telefoni', { timeout: 10000 }).catch(() => {});
    registro.controlla('impostazioni di F: la voce «Telefoni abilitati»', Boolean(await F.pagina.$('#sf-voce-telefoni')));
    await misura(registro, F.pagina, '06-impostazioni-di-francesco', { ambito: '.in-impostazioni[data-modulo="stato-fatture"]' });

    // --- §6.2 A chiede, F inquadra e abilita ---------------------------------------------------
    registro.titolo('§6.2 A chiede, F inquadra il QR dallo schermo di A e abilita; A cerca');
    const A = conErrori(await apri(browser, app, flow, { autore: 'Maurizio Lando' }));
    await aiuto.attendiInstallazione(A.pagina);
    await A.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await A.pagina.waitForSelector('#sf-chiedi');
    await misura(registro, A.pagina, '01-chiedi-l-accesso');
    await A.pagina.selectOption('#sf-nome', 'Maurizio Lando');
    await A.pagina.click('#sf-chiedi');
    await A.pagina.waitForSelector('#sf-qr svg', { timeout: 20000 });
    registro.controlla('A: «Fai inquadrare a Francesco» e il codice', /Fai inquadrare a Francesco/.test(await testo(A.pagina, '#sf-qr-scheda')) && CODICE_RE.test(await testo(A.pagina, '#sf-codice')));
    const contenutoA = await A.pagina.$eval('#sf-qr', e => e.dataset.contenuto);
    // Dalla 0.51.0 il QR si legge dai pixel nei DUE temi: nero su bianco, col suo
    // margine bianco, anche con la pagina blu-notte (capitolo «App di cantiere»,
    // «Tema scuro» e «QR»).
    for (const tema of ['chiaro', 'scuro']) {
      await A.pagina.evaluate(t => window.temaApp.imposta(t), tema);
      for (const [w, h] of [[390, 844], [360, 800]]) {
        await A.pagina.setViewportSize({ width: w, height: h });
        await A.pagina.waitForTimeout(300);
        let lettura;
        try {
          lettura = await leggiQrDalloSchermo(A.pagina);
        } catch (e) {
          lettura = { testo: `illeggibile: ${e.message}`, pxModulo: 0 };
        }
        registro.dice(`QR di A a ${w}×${h}, tema ${tema}`, `versione ${lettura.versione}, livello ${lettura.livello}, ${lettura.pxModulo.toFixed(1)} px per modulo`);
        registro.controlla(`§6.9 QR leggibile a ${w}×${h}, tema ${tema}: letto dai pixel, uguale alla richiesta`, lettura.testo === contenutoA, lettura.testo);
        registro.controlla(`§6.9 a ${w}×${h}, tema ${tema}, ogni modulo del QR è di almeno 3 px`, lettura.pxModulo >= 3, lettura.pxModulo.toFixed(2));
        // Capitolo «QR» (0.51.1): 8 px per modulo dove entra, altrimenti il più grande che entra
        // (33 moduli + 4 di margine per lato = 41 nella larghezza del riquadro).
        const utile = await A.pagina.$eval('#sf-qr', e => e.getBoundingClientRect().width);
        const atteso = Math.min(8, utile / 41) - 0.1;
        registro.controlla(`§6.9 a ${w}×${h}, tema ${tema}, il modulo del QR è di ${Math.min(8, utile / 41).toFixed(2)} px (8 dove entra, altrimenti il più grande che entra su ${Math.round(utile)} px)`, lettura.pxModulo >= atteso, `${lettura.pxModulo.toFixed(2)} px, atteso ≥ ${atteso.toFixed(2)}`);
        // Capitolo «App di cantiere», «QR»: margine bianco di almeno 4 moduli su
        // tutti i lati, misurato dai pixel (il più stretto dei quattro).
        registro.controlla(`§6.9 a ${w}×${h}, tema ${tema}, zona bianca attorno al QR ≥ 4 moduli per lato (tolleranza: un pixel di bordo sfumato)`, lettura.margineModuli >= 3.85, `${(lettura.margineModuli || 0).toFixed(2)} moduli`);
      }
      const riquadro = await A.pagina.$eval('#sf-qr', e => ({ fondo: getComputedStyle(e).backgroundColor, pagina: getComputedStyle(document.body).backgroundColor }));
      registro.controlla(`il riquadro del QR resta bianco col tema ${tema} (pagina ${riquadro.pagina})`, riquadro.fondo === 'rgb(255, 255, 255)', riquadro.fondo);
    }
    await A.pagina.evaluate(() => window.temaApp.imposta('chiaro'));
    await A.pagina.setViewportSize({ width: 390, height: 844 });
    registro.controlla('il QR porta solo prefisso, impronta e codice', new RegExp(`^LLISF1:[A-Za-z0-9_-]{43}:${CODICE_RE.source.slice(1)}`).test(contenutoA), contenutoA);
    await misura(registro, A.pagina, '02-qr-fai-inquadrare-a-francesco');
    const lettoDaA = (await leggiQrDalloSchermo(A.pagina)).testo;

    await F.pagina.goto(app.indirizzo + '/index.html#/stato-fatture/telefoni');
    await F.pagina.waitForSelector('#sf-in-attesa .sf-telefono', { timeout: 20000 });
    const attesa = await testo(F.pagina, '#sf-in-attesa');
    registro.controlla('F: «In attesa» mostra Maurizio Lando, e non Francesco', attesa.includes('Maurizio Lando') && !attesa.includes('Francesco Lando'), attesa.replace(/\s+/g, ' ').slice(0, 160));
    // Il codice lo legge Francesco sullo schermo di A: né a video né nella
    // pagina di F (attributi compresi) deve arrivare dal server.
    const paginaF = await F.pagina.content();
    registro.controlla('F: il codice di A non arriva dal server (né a video né nella pagina)', !paginaF.includes(contenutoA.split(':')[2]), contenutoA.split(':')[2]);
    const abilitatiF = await testo(F.pagina, '#sf-abilitati');
    registro.controlla('F: fra gli abilitati Francesco Lando «amministratore», senza «Revoca»', /Francesco Lando[\s\S]*amministratore/.test(abilitatiF) && (await F.pagina.$$(`[data-revoca="${impF}"]`)).length === 0, abilitatiF.replace(/\s+/g, ' ').slice(0, 120));
    await F.pagina.evaluate(t => { window.__qrDaLeggere = t; }, lettoDaA);
    await F.pagina.click('#sf-inquadra');
    await F.pagina.waitForSelector('#sf-abilita-letto', { timeout: 20000 });
    const trovato = await testo(F.pagina, '#sf-trovato');
    registro.controlla('letto il QR: nome e data della richiesta, poi «Abilita»', /Maurizio Lando/.test(trovato) && /Richiesta del \d{2}\/\d{2}\/\d{4}/.test(trovato), trovato.replace(/\s+/g, ' '));
    registro.controlla('fotocamera chiusa dopo la lettura', await F.pagina.$eval('#sf-lettore', e => e.classList.contains('nascosto')));
    await misura(registro, F.pagina, '05-telefono-inquadrato');
    await F.pagina.click('#sf-abilita-letto');
    await aiuto.attendi(F.pagina, () => /Maurizio Lando/.test((document.querySelector('#sf-abilitati') || {}).innerText || ''), 'A fra gli abilitati', 20000);
    const impA = contenutoA.split(':')[1];
    registro.controlla('A in `abilitati`, non più in attesa', telefoni.righe.has(`abilitati|${impA}`) && !telefoni.righe.has(`in-attesa|${impA}`));

    await A.pagina.click('#sf-controlla');
    await A.pagina.waitForSelector('#sf-ricerca', { timeout: 20000 });
    const tA = await tessere(A.pagina, app);
    registro.controlla('A abilitato: la tessera «Stato fatture» in home', tA.includes('#/stato-fatture'), tA.join(' '));
    // La tessera in home è della shell, come le altre: solo la regola dei 44.
    await misura(registro, A.pagina, '07-home-con-stato-fatture', { ambito: null });
    await A.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await A.pagina.waitForSelector('#sf-cerca', { timeout: 20000 });
    await misura(registro, A.pagina, '03-ricerca');
    await A.pagina.selectOption('#sf-cantiere', 'MNG');
    await A.pagina.click('#sf-cerca');
    await A.pagina.waitForSelector('#sf-elenco .sf-riga', { timeout: 20000 });
    let righe = await A.pagina.$$eval('#sf-elenco .sf-riga', r => r.length);
    registro.controlla('A cerca MNG: 50 righe', righe === 50, String(righe));
    // Dopo «Cerca» la pagina scorre da sola ai risultati (controllo del
    // Designer): senza, la prima fattura parte quasi in fondo allo schermo.
    const scorrimento = [];
    for (const [w, h] of [[390, 844], [360, 800]]) {
      await A.pagina.setViewportSize({ width: w, height: h });
      await A.pagina.evaluate(() => window.scrollTo(0, 0));
      await tornaAllaRicerca(A.pagina);
      await A.pagina.evaluate(() => window.scrollTo(0, 0));
      await A.pagina.click('#sf-cerca');
      await A.pagina.waitForSelector('#sf-elenco .sf-riga', { timeout: 20000 });
      await A.pagina.waitForTimeout(300);
      const s = await A.pagina.evaluate(() => {
        const r = document.querySelector('#sf-elenco .sf-riga').getBoundingClientRect();
        return { scrollY: Math.round(window.scrollY), primaRiga: Math.round(r.top), alto: window.innerHeight };
      });
      scorrimento.push({ w, h, ...s });
      // Dalla 0.51.0 i risultati sostituiscono il modulo e partono dall'alto: la
      // pagina non ha più bisogno di scorrere da sola (prima il modulo restava
      // sopra l'elenco). Conta che la prima fattura stia nella metà alta.
      registro.controlla(`dopo «Cerca» a ${w}×${h} la prima fattura sta nella metà alta dello schermo`, s.primaRiga >= 0 && s.primaRiga < s.alto / 2, JSON.stringify(s));
    }
    await A.pagina.setViewportSize({ width: 390, height: 844 });
    registro.dice('scorrimento', JSON.stringify(scorrimento));
    // La pillola dello stato: testo scuro ≥ 4,5:1 sul suo fondo, il colore
    // dello stato nel bordo da 2 px. Tutti gli stati, anche quelli che la
    // lista finta non mostra (pillole di prova aggiunte e tolte).
    const pillole = await A.pagina.evaluate(() => {
      const classi = ['sf-stato-pagata', 'sf-stato-da-pagare', 'sf-stato-autorizzata', 'sf-stato-scaduta', 'sf-stato-scaduta-autorizzata', 'sf-stato-chiedere', 'sf-stato-altro'];
      const fondo = el => {
        for (let e = el; e; e = e.parentElement) {
          const c = getComputedStyle(e).backgroundColor;
          if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c;
        }
        return 'rgb(255, 255, 255)';
      };
      const contenitore = document.querySelector('#sf-elenco .sf-riga');
      return classi.map(k => {
        const s = document.createElement('span');
        s.className = `sf-stato ${k}`;
        s.textContent = 'Prova';
        contenitore.appendChild(s);
        const st = getComputedStyle(s);
        const r = { classe: k, testo: st.color, fondo: fondo(s), bordo: st.borderTopColor, spessore: st.borderTopWidth, px: st.fontSize };
        s.remove();
        return r;
      });
    });
    const misure = pillole.map(p => ({ ...p, rapporto: Math.round(contrasto(p.testo, p.fondo) * 10) / 10 }));
    registro.dice('pillole', misure.map(p => `${p.classe} ${p.rapporto}:1 bordo ${p.spessore} ${p.bordo}`).join(' | '));
    registro.controlla('pillola dello stato: testo ≥ 4,5:1 in tutti gli stati', misure.every(p => p.rapporto >= 4.5), misure.map(p => `${p.classe} ${p.rapporto}`).join(', '));
    registro.controlla('pillola dello stato: bordo da 2 px del colore dello stato, diverso dal testo', misure.every(p => p.spessore === '2px' && p.bordo !== p.testo), misure.map(p => `${p.spessore} ${p.bordo}`).join(', '));
    registro.controlla('«Lista aggiornata il 02/12/2026 21:00»', (await testo(A.pagina, '#sf-aggiornata')) === 'Lista aggiornata il 02/12/2026 21:00', await testo(A.pagina, '#sf-aggiornata'));
    const prima = await testo(A.pagina, '#sf-elenco .sf-riga');
    registro.dice('prima riga', prima.replace(/\s+/g, ' '));
    registro.controlla('la riga dice fornitore, totale in euro, numero e data, cantiere, stato', /Fornitore di prova/.test(prima) && /€/.test(prima) && /n\. P-\d+ del \d{2}\/\d{2}\/\d{4}/.test(prima) && /MNG/.test(prima)
      && /(Pagata|Da pagare|Autorizzata, ancora da pagare|Scaduta|Scaduta, autorizzata)/.test(prima));
    // --- 0.52.0: i cinque stati col loro segno e colore, «Apri la fattura»
    // e la riga fissa sotto il conteggio (capitolo, *Stati delle fatture* e
    // «Apri la fattura», 05/12/2026). «Scaduta, autorizzata» è rara nella lista
    // finta: il suo colore si prova con la pillola di prova, non nella pagina;
    // rossa come «Scaduta», col segno ◭ (Designer, 05/12/2026 18:20).
    registro.titolo('0.52.0 Cinque stati col segno, «Apri la fattura», riga «solo dalla rete dell\'ufficio»');
    const stati052 = await A.pagina.evaluate(() => {
      const atteso = { Pagata: ['sf-stato-pagata', 'spunta'], 'Autorizzata, ancora da pagare': ['sf-stato-autorizzata', 'mezzo'], 'Da pagare': ['sf-stato-da-pagare', 'cerchio'], Scaduta: ['sf-stato-scaduta', 'triangolo'], 'Scaduta, autorizzata': ['sf-stato-scaduta-autorizzata', 'triangoloMezzo'] };
      const visti = {};
      const guasti = [];
      for (const p of document.querySelectorAll('#sf-elenco .sf-stato')) {
        const parola = p.textContent.trim();
        const s = p.querySelector('svg.sf-segno');
        const a = atteso[parola];
        visti[parola] = (visti[parola] || 0) + 1;
        if (!a) { if (s) guasti.push(`${parola}: segno che non va`); continue; }
        if (!p.classList.contains(a[0])) guasti.push(`${parola}: classe ${p.className}`);
        if (!s || s.dataset.segno !== a[1]) guasti.push(`${parola}: segno ${s ? s.dataset.segno : 'assente'}`);
        else if (getComputedStyle(s).color !== getComputedStyle(p).borderTopColor) guasti.push(`${parola}: segno ${getComputedStyle(s).color} bordo ${getComputedStyle(p).borderTopColor}`);
        if (getComputedStyle(p).color === getComputedStyle(p).borderTopColor) guasti.push(`${parola}: parola colorata`);
      }
      const v = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
      const colore = n => { const d = document.createElement('i'); d.style.color = `var(${n})`; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };
      const bordi = {};
      for (const [parola, [classe]] of Object.entries(atteso)) {
        const s = document.createElement('span');
        s.className = `sf-stato ${classe}`;
        document.querySelector('#sf-elenco').appendChild(s);
        bordi[parola] = getComputedStyle(s).borderTopColor;
        s.remove();
      }
      const colori = { Pagata: colore('--app-ok'), 'Autorizzata, ancora da pagare': colore('--app-neutro'), 'Da pagare': colore('--app-attesa'), Scaduta: colore('--app-errore'), 'Scaduta, autorizzata': colore('--app-errore') };
      for (const parola of Object.keys(atteso)) if (bordi[parola] !== colori[parola]) guasti.push(`${parola}: bordo ${bordi[parola]} invece di ${colori[parola]}`);
      return { visti, guasti, gettoni: Boolean(v('--app-ok')) };
    });
    registro.dice('stati visti nella pagina', JSON.stringify(stati052.visti));
    registro.controlla('i quattro stati compaiono nella lista finta (Pagata, Autorizzata, Da pagare, Scaduta)', ['Pagata', 'Autorizzata, ancora da pagare', 'Da pagare', 'Scaduta'].every(s => stati052.visti[s] > 0), JSON.stringify(stati052.visti));
    registro.controlla('ogni stato ha la sua classe, il suo segno nel colore del bordo, la parola non colorata; colori: Pagata verde, Autorizzata grigia, Da pagare gialla, Scaduta e Scaduta autorizzata rosse', stati052.gettoni && stati052.guasti.length === 0, stati052.guasti.join(' | '));
    const apriFattura = await A.pagina.evaluate(() => {
      const righe = [...document.querySelectorAll('#sf-elenco .sf-riga')];
      const con = righe.filter(r => r.querySelector('a.sf-apri'));
      const misure = con.map(r => {
        const a = r.querySelector('a.sf-apri');
        const ra = a.getBoundingClientRect();
        const rr = r.getBoundingClientRect();
        const stato = r.querySelector('.sf-stato').getBoundingClientRect();
        return {
          testo: a.textContent.trim(), href: a.getAttribute('href'), target: a.target, rel: a.rel,
          alto: Math.round(ra.height), largo: Math.round(ra.width), rigaLarga: Math.round(rr.width),
          sinistra: Math.round(ra.left - rr.left), sotto: ra.top >= stato.bottom, ultimo: r.lastElementChild === a,
          secondario: a.classList.contains('btn-secondario') && !a.classList.contains('btn-primario'),
        };
      });
      const conta = document.querySelector('#sf-conta');
      const riga = document.querySelector('#sf-solo-ufficio');
      return { righe: righe.length, con: con.length, misure, riga: riga ? riga.textContent : '', dopoConta: Boolean(conta && riga && conta.nextElementSibling === riga) };
    });
    registro.dice('«Apri la fattura»', `${apriFattura.con} righe su ${apriFattura.righe}; prima: ${JSON.stringify(apriFattura.misure[0])}`);
    registro.controlla('«Apri la fattura» solo sulle righe con la copia leggibile (né tutte né nessuna)', apriFattura.con > 0 && apriFattura.con < apriFattura.righe, `${apriFattura.con} su ${apriFattura.righe}`);
    registro.controlla('il pulsante apre la copia in una pagina nuova (href della lista, target _blank, rel noopener)', apriFattura.misure.every(m => m.testo === 'Apri la fattura' && /^http:\/\/server-di-prova\.invalid\/fatture\/Prova\/P-\d+\.pdf$/.test(m.href) && m.target === '_blank' && /noopener/.test(m.rel)),
      JSON.stringify(apriFattura.misure.filter(m => !(m.testo === 'Apri la fattura' && m.target === '_blank')).slice(0, 2)));
    registro.controlla('il pulsante: secondario, alto ≥ 56 px, a sinistra, largo quanto il testo, in fondo alla riga sotto lo stato', apriFattura.misure.every(m => m.secondario && m.alto >= 56 && m.sinistra <= 16 && m.largo < m.rigaLarga / 2 && m.sotto && m.ultimo),
      JSON.stringify(apriFattura.misure.filter(m => !(m.secondario && m.alto >= 56 && m.sinistra <= 16 && m.largo < m.rigaLarga / 2 && m.sotto && m.ultimo)).slice(0, 2)));
    registro.controlla('sotto il conteggio, sempre: «Le fatture si aprono solo dalla rete dell\'ufficio.»', apriFattura.dopoConta && apriFattura.riga === 'Le fatture si aprono solo dalla rete dell\'ufficio.', apriFattura.riga);
    // I collegamenti che non sono indirizzi web li scarta già la funzione
    // (collaudo delle funzioni, «0.52.0»); qui si guarda il pubblicato.
    const cattivi = await A.pagina.$$eval('#sf-elenco a.sf-apri', a => a.map(x => x.getAttribute('href')).filter(h => !/^https?:\/\//.test(h)));
    registro.controlla('nessun pulsante con un indirizzo che non sia http o https', cattivi.length === 0, cattivi.join(' | '));
    const pagata = await A.pagina.$$eval('#sf-elenco .sf-riga', r => r.map(x => x.innerText).find(t => /Pagata/.test(t)) || '');
    registro.controlla('una riga pagata dice «pagata il …»', /pagata il \d{2}\/\d{2}\/\d{4}/.test(pagata), pagata.replace(/\s+/g, ' '));
    await A.pagina.click('#sf-altre');
    await aiuto.attendi(A.pagina, () => document.querySelectorAll('#sf-elenco .sf-riga').length === 100, '100 righe dopo «Altre»', 20000);
    righe = await A.pagina.$$eval('#sf-elenco .sf-riga', r => r.length);
    registro.controlla('«Altre»: 100 righe', righe === 100, String(righe));
    await A.pagina.$eval('#sf-risultati', e => e.scrollIntoView({ block: 'start' }));
    await misura(registro, A.pagina, '04-risultati');

    // --- 0.51.0: la fascia con la ricerca fatta, le etichette toccabili, gli importi
    // Rilievo del revisore: una ricerca lenta non deve ridisegnarsi sopra la pagina dove sei finito.
    registro.titolo('0.51.0 Una ricerca lenta, e intanto si va in home: la risposta non si disegna sopra la home');
    await tornaAllaRicerca(A.pagina);
    const erroriPrima = A.errori.length;
    ritardoCerca = 2500;
    await A.pagina.click('#sf-cerca');
    await A.pagina.evaluate(() => { location.hash = '#/home'; });
    await A.pagina.waitForSelector('.griglia-moduli', { timeout: 10000 });
    await A.pagina.waitForTimeout(4000);
    ritardoCerca = 0;
    const dopoLaRisposta = await A.pagina.evaluate(() => ({ risultati: document.querySelector('#sf-risultati') !== null, ricerca: document.querySelector('#sf-ricerca') !== null, tessere: document.querySelectorAll('.griglia-moduli .tessera').length }));
    registro.controlla('arrivata la risposta, la home è ancora la home (nessun risultato disegnato sopra, tessere al loro posto)', !dopoLaRisposta.risultati && !dopoLaRisposta.ricerca && dopoLaRisposta.tessere >= 3, JSON.stringify(dopoLaRisposta));
    registro.controlla('e nessun errore di pagina', A.errori.length === erroriPrima, A.errori.slice(erroriPrima).join(' | '));
    await A.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await A.pagina.waitForSelector('#sf-cerca', { timeout: 20000 });
    await A.pagina.selectOption('#sf-cantiere', 'MNG');
    await A.pagina.click('#sf-cerca');
    await A.pagina.waitForSelector('#sf-elenco .sf-riga', { timeout: 20000 });

    registro.titolo('0.51.0 Risultati: etichette toccabili, nota in fondo, importi col punto delle migliaia');
    const fascia = await A.pagina.evaluate(() => {
      const e = [...document.querySelectorAll('#sf-fascia .sf-etichetta')];
      const conta = document.querySelector('#sf-conta');
      const agg = document.querySelector('#sf-aggiornata');
      const elenco = document.querySelector('#sf-elenco');
      return {
        etichette: e.map(x => ({ campo: x.dataset.campo, testo: x.innerText.replace(/\s+/g, ' ').trim(), alt: Math.round(x.getBoundingClientRect().height) })),
        conta: conta.innerText.trim(),
        notaInFondo: Boolean(elenco.compareDocumentPosition(agg) & Node.DOCUMENT_POSITION_FOLLOWING),
        contaSottoFascia: Boolean(document.querySelector('#sf-fascia').contains(conta)),
        cambia: /\bCambia\b/.test(document.querySelector('#vista').innerText),
        scorrimento: Math.max(document.documentElement.scrollWidth, window.innerWidth) - 390,
        totali: [...document.querySelectorAll('.sf-totale')].map(x => x.textContent.trim()),
      };
    });
    registro.dice('fascia', JSON.stringify({ etichette: fascia.etichette, conta: fascia.conta }));
    registro.controlla('la fascia ha il cantiere («MNG - via Monginevro 181») e lo stato («Tutti gli stati»), ognuna alta ≥ 56 px, col segno ▾',
      fascia.etichette.length === 2 && fascia.etichette[0].campo === 'cantiere' && /^MNG - via Monginevro 181/.test(fascia.etichette[0].testo)
      && fascia.etichette[1].campo === 'stato' && /^Tutti gli stati/.test(fascia.etichette[1].testo)
      && fascia.etichette.every(x => x.alt >= TOCCO && /▾/.test(x.testo)), JSON.stringify(fascia.etichette));
    registro.controlla('sotto la fascia il conteggio, e «Cambia» non c’è', fascia.contaSottoFascia && /fatture/.test(fascia.conta) && !fascia.cambia, fascia.conta);
    registro.controlla('la nota sull’aggiornamento sta in fondo, dopo le fatture', fascia.notaInFondo);
    registro.controlla('nessuno scorrimento orizzontale', fascia.scorrimento <= 0, String(fascia.scorrimento));
    const formato = /^-?\d{1,3}(\.\d{3})*,\d{2}\s€$/;
    registro.controlla('tutti gli importi a video: punto delle migliaia e virgola dei decimali', fascia.totali.length > 0 && fascia.totali.every(t => formato.test(t)),
      fascia.totali.filter(t => !formato.test(t)).slice(0, 5).join(', '));
    const importi = await A.pagina.evaluate(async () => {
      const m = await import('./modules/stato-fatture/index.js');
      return [4180.5, -142.8, -1234, 999.9, 1000, 12345678.9, 0].map(n => m.euro(n).replace(/\u00a0/g, ' '));
    });
    registro.controlla('euro(): «4.180,50 €», «-142,80 €», «-1.234,00 €», «999,90 €», «1.000,00 €» anche a quattro cifre, «12.345.678,90 €», «0,00 €»',
      importi.join('|') === '4.180,50 €|-142,80 €|-1.234,00 €|999,90 €|1.000,00 €|12.345.678,90 €|0,00 €', importi.join('|'));
    // Un tocco sull'etichetta dello stato riporta alla ricerca con quel campo già
    // aperto e i filtri di prima al loro posto; quello sul cantiere, sul cantiere.
    await A.pagina.click('.sf-etichetta[data-campo="stato"]');
    await A.pagina.waitForSelector('#sf-cerca', { timeout: 20000 });
    const apertoStato = await A.pagina.evaluate(() => ({ attivo: document.activeElement && document.activeElement.id, cantiere: document.querySelector('#sf-cantiere').value }));
    registro.controlla('tocco su «Tutti gli stati»: la ricerca con il campo Stato in primo piano e il cantiere MNG ancora scelto', apertoStato.attivo === 'sf-stato' && apertoStato.cantiere === 'MNG', JSON.stringify(apertoStato));
    await A.pagina.click('#sf-cerca');
    await A.pagina.waitForSelector('#sf-elenco .sf-riga', { timeout: 20000 });
    await A.pagina.click('.sf-etichetta[data-campo="cantiere"]');
    await A.pagina.waitForSelector('#sf-cerca', { timeout: 20000 });
    const apertoCantiere = await A.pagina.evaluate(() => document.activeElement && document.activeElement.id);
    registro.controlla('tocco sull’etichetta del cantiere: la ricerca con il campo Cantiere in primo piano', apertoCantiere === 'sf-cantiere', String(apertoCantiere));
    await A.pagina.click('#sf-cerca');
    await A.pagina.waitForSelector('#sf-elenco .sf-riga', { timeout: 20000 });
    const letture = finta.stato.richieste.filter(u => u.includes('/items?'));
    registro.controlla('§6.7 ogni lettura della lista con $top=50', letture.length >= 2 && letture.every(u => u.includes('$top=50')), String(letture.length));
    registro.controlla('§6.7 nessuna lettura sopra la soglia (registro delle funzioni vuoto)', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controlla('registro degli accessi: impronta, nome e filtri, senza risultati',
      // 6: la ricerca, le due del ritorno ai risultati (390 e 360), «Altre» e le due
      // di «tocco sull'etichetta» (stato e cantiere, dalla 0.51.0), la ricerca lenta
      // lasciata a metà andando in home e quella che la rifà.
      accessi.length === 8 && accessi[0] === `cerca impronta=${impA} nome="Maurizio Lando" filtri={"cantiere":"MNG"}` && !accessi.join('').includes('Fornitore'), accessi.join(' | '));

    // Fornitore e stato.
    await tornaAllaRicerca(A.pagina);
    await A.pagina.selectOption('#sf-cantiere', '');
    await A.pagina.fill('#sf-fornitore', 'Fo');
    await A.pagina.click('#sf-cerca');
    registro.controlla('fornitore di 2 lettere: «almeno 3 lettere», nessuna richiesta', /almeno 3 lettere/.test(await testo(A.pagina, '#sf-esito')));
    await A.pagina.fill('#sf-fornitore', 'fornitore di prova 01');
    await A.pagina.selectOption('#sf-stato', 'Da pagare');
    // Dalla 0.51.0 il modulo di ricerca non ha elenco sotto: l'attesa riguarda la risposta nuova.
    await A.pagina.click('#sf-cerca');
    await aiuto.attendi(A.pagina, () => /fattur/.test((document.querySelector('#sf-conta') || {}).innerText || ''), 'risultati per fornitore', 20000);
    const perFornitore = await A.pagina.$$eval('#sf-elenco .sf-riga', r => r.map(x => x.innerText));
    registro.controlla('fornitore «fornitore di prova 01» e Da pagare: solo righe che tornano', perFornitore.length > 0 && perFornitore.every(t => /Fornitore di prova 01\d/.test(t) && /Da pagare/.test(t)), String(perFornitore.length));

    // --- §6.5 la chiave non si esporta --------------------------------------------------
    registro.titolo('§6.5 La chiave privata non si esporta');
    const chiaveA = await A.pagina.evaluate(async () => {
      const db = await new Promise(r => { const q = indexedDB.open('llitalia-dispositivo'); q.onsuccess = () => r(q.result); });
      const rec = await new Promise(r => { const g = db.transaction('chiavi').objectStore('chiavi').get('telefono'); g.onsuccess = () => r(g.result); });
      db.close();
      const esiti = {};
      for (const f of ['pkcs8', 'jwk', 'raw']) {
        try { await crypto.subtle.exportKey(f, rec.privata); esiti[f] = 'esportata'; } catch (e) { esiti[f] = e.name; }
      }
      const firma = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, rec.privata, new TextEncoder().encode('prova'));
      return { esiti, extractable: rec.privata.extractable, tipo: rec.privata.type, curva: rec.privata.algorithm.namedCurve, firma: firma.byteLength, campi: Object.keys(rec).sort() };
    });
    registro.dice('chiave di A', chiaveA);
    registro.controlla('privata, P-256, extractable falso', chiaveA.tipo === 'private' && chiaveA.curva === 'P-256' && chiaveA.extractable === false);
    registro.controlla('exportKey pkcs8, jwk e raw: tutti falliti', Object.values(chiaveA.esiti).every(v => v !== 'esportata'), JSON.stringify(chiaveA.esiti));
    registro.controlla('la firma funziona (64 byte, r||s)', chiaveA.firma === 64);

    // --- §6.6 niente copie --------------------------------------------------------------
    registro.titolo('§6.6 Nessuna risposta dello Stato fatture in cache, in IndexedDB o in localStorage');
    const copie = await A.pagina.evaluate(async () => {
      const inCache = [];
      for (const n of await caches.keys()) {
        const c = await caches.open(n);
        for (const r of await c.keys()) if (/\/stato-fatture(\?|$)/.test(new URL(r.url).pathname + new URL(r.url).search.slice(0, 1))) inCache.push(r.url);
      }
      const testi = [];
      for (const d of await indexedDB.databases()) {
        const db = await new Promise(r => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result); q.onerror = () => r(null); });
        if (!db) continue;
        for (const s of db.objectStoreNames) {
          const tutto = await new Promise(r => { const g = db.transaction(s).objectStore(s).getAll(); g.onsuccess = () => r(g.result); g.onerror = () => r([]); });
          testi.push(JSON.stringify(tutto));
        }
        db.close();
      }
      return { inCache, idb: testi.join(' '), ls: JSON.stringify({ ...localStorage }) };
    });
    registro.controlla('cache del service worker: 0 risposte di stato-fatture', copie.inCache.length === 0, copie.inCache.join(' '));
    registro.controlla('IndexedDB: 0 «Fornitore di prova», 0 numeri di fattura', !/Fornitore di prova|"P-\d+"/.test(copie.idb));
    registro.controlla('localStorage: 0 «Fornitore di prova»', !/Fornitore di prova/.test(copie.ls));

    // --- §6.4 firme, istanti, nonce dal browser -----------------------------------------
    registro.titolo('§6.4 Firma alterata, istante vecchio, nonce ripetuto: rifiutati');
    const manomissioni = await A.pagina.evaluate(async () => {
      const s = await import('./modules/stato-fatture/servizio.js');
      const f = await import('./modules/stato-fatture/firma.js');
      const k = await import('./core/chiave-telefono.js');
      const { indirizzo, token } = s.indirizzoStatoFatture();
      const c = await k.chiaveTelefono();
      const manda = corpo => fetch(indirizzo, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
        .then(async r => `${r.status} ${(await r.json()).esito}`);
      const firmato = async extra => {
        const d = { token, azione: 'cerca', impronta: c.impronta, parametri: { cantiere: 'MNG' }, istante: Date.now(), ...extra };
        d.firma = await k.firmaConTelefono(f.testoDaFirmare(d));
        return d;
      };
      const alterata = await firmato({ nonce: 'alterata-0000000000001' });
      alterata.firma = alterata.firma.slice(0, 10) + (alterata.firma[10] === 'A' ? 'B' : 'A') + alterata.firma.slice(11);
      const vecchia = await firmato({ nonce: 'vecchia-00000000000001', istante: Date.now() - 180000 });
      const doppia = await firmato({ nonce: 'doppia-000000000000001' });
      return { alterata: await manda(alterata), vecchia: await manda(vecchia), prima: await manda(doppia), seconda: await manda(doppia) };
    });
    registro.dice('risposte', manomissioni);
    registro.controlla('firma alterata: 401 firma_non_valida', manomissioni.alterata === '401 firma_non_valida');
    registro.controlla('istante di 3 minuti fa: 401 istante_fuori_finestra', manomissioni.vecchia === '401 istante_fuori_finestra');
    registro.controlla('nonce ripetuto: la prima 200, la seconda 401 nonce_ripetuto', manomissioni.prima === '200 ok' && manomissioni.seconda === '401 nonce_ripetuto');
    await A.pagina.evaluate(() => { const vero = Date.now; window.__dateNow = vero; Date.now = () => vero() + 180000; });
    await tornaAllaRicerca(A.pagina);
    await A.pagina.selectOption('#sf-stato', '');
    await A.pagina.fill('#sf-fornitore', '');
    await A.pagina.selectOption('#sf-cantiere', 'MAR');
    await A.pagina.click('#sf-cerca');
    await aiuto.attendi(A.pagina, () => /ora di questo telefono/.test((document.querySelector('#sf-esito') || {}).innerText || ''), 'frase dell\'ora', 20000);
    registro.controlla('orologio di A avanti di 3 minuti: la frase dell\'ora, col caso tecnico', /ora di questo telefono è sbagliata di più di 2 minuti.*istante_fuori_finestra, HTTP 401/.test(await testo(A.pagina, '#sf-esito')), await testo(A.pagina, '#sf-esito'));
    await A.pagina.evaluate(() => { Date.now = window.__dateNow; });

    // --- senza rete ------------------------------------------------------------------------
    registro.titolo('Senza rete: «Serve la connessione.», e niente di più');
    // Prima una ricerca riuscita (MAR), poi un'altra con un filtro diverso
    // senza rete: l'elenco di MAR non deve restare sotto filtri che non sono
    // i suoi (rilievo del collaudo da telefono sulla 0.50.0).
    await A.pagina.click('#sf-cerca');
    await A.pagina.waitForSelector('#sf-elenco .sf-riga', { timeout: 20000 });
    await A.contesto.setOffline(true);
    await tornaAllaRicerca(A.pagina);
    await A.pagina.selectOption('#sf-stato', 'Pagata');
    await A.pagina.click('#sf-cerca');
    await aiuto.attendi(A.pagina, () => /connessione/.test((document.querySelector('#sf-esito') || {}).innerText || ''), 'frase senza rete', 10000);
    registro.controlla('telefono senza rete: esattamente «Serve la connessione.»', (await testo(A.pagina, '#sf-esito')).trim() === 'Serve la connessione.', await testo(A.pagina, '#sf-esito'));
    registro.controlla('senza rete: nessun elenco di prima sotto filtri che non sono i suoi', (await A.pagina.$$('.sf-riga')).length === 0, String((await A.pagina.$$('.sf-riga')).length));
    await A.pagina.goto(app.indirizzo + '/index.html#/home');
    await A.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await aiuto.attendi(A.pagina, () => /connessione/.test((document.querySelector('#sf-frase') || {}).innerText || ''), 'frase all\'apertura senza rete', 10000);
    registro.controlla('modulo aperto senza rete: la frase e nessun pulsante', (await testo(A.pagina, '#sf-frase')).trim() === 'Serve la connessione.' && (await A.pagina.$$('#vista button')).length === 0);
    await A.contesto.setOffline(false);
    await A.pagina.goto(app.indirizzo + '/index.html#/home');
    await A.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await A.pagina.waitForSelector('#sf-cerca', { timeout: 20000 });
    await A.pagina.selectOption('#sf-cantiere', 'MAR');
    await A.pagina.click('#sf-cerca');
    await A.pagina.waitForSelector('#sf-elenco .sf-riga', { timeout: 20000 });
    await A.contesto.setOffline(true);
    await tornaAllaRicerca(A.pagina);
    await A.pagina.click('#sf-cerca');
    await aiuto.attendi(A.pagina, () => /connessione/.test((document.querySelector('#sf-esito') || {}).innerText || ''), 'frase senza rete (schermata)', 10000);
    await misura(registro, A.pagina, '08-serve-la-connessione');
    await A.contesto.setOffline(false);
    await flow.sospendi();
    await A.pagina.evaluate(() => { document.querySelector('#sf-esito').innerHTML = ''; });
    await A.pagina.click('#sf-cerca');
    await aiuto.attendi(A.pagina, () => /connessione/.test((document.querySelector('#sf-esito') || {}).innerText || ''), 'frase col server spento', 30000);
    registro.controlla('server spento: «Serve la connessione.»', (await testo(A.pagina, '#sf-esito')).trim() === 'Serve la connessione.', await testo(A.pagina, '#sf-esito'));
    await flow.riprendi();

    // --- §6.8 campo mancante ---------------------------------------------------------------
    registro.titolo('§6.8 Un campo che manca nella lista: errore chiaro, non un elenco vuoto');
    finta.stato.colonne.delete('Totale');
    await A.pagina.click('#sf-cerca');
    await aiuto.attendi(A.pagina, () => /cambiata/.test((document.querySelector('#sf-esito') || {}).innerText || ''), 'frase del campo mancante', 20000);
    registro.controlla('a video: la lista è cambiata e non si legge più (lista_campi_mancanti, HTTP 502)', /cambiata e non si legge più.*lista_campi_mancanti, HTTP 502/.test(await testo(A.pagina, '#sf-esito')), await testo(A.pagina, '#sf-esito'));
    registro.controlla('nel registro: «campi mancanti nella lista StatoFatture: Totale»', registroFunzioni.includes('lista: campi mancanti nella lista StatoFatture: Totale'), registroFunzioni.join(' | '));
    finta.stato.colonne.add('Totale');

    // --- §6.3 G non amministratore -------------------------------------------------------------
    registro.titolo('§6.3 Un telefono abilitato ma non amministratore non abilita, non revoca, non elenca');
    const G = conErrori(await apri(browser, app, flow, { autore: 'Giovanni Lippolis' }));
    await aiuto.attendiInstallazione(G.pagina);
    await G.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await G.pagina.waitForSelector('#sf-chiedi');
    await G.pagina.selectOption('#sf-nome', 'Giovanni Lippolis');
    await G.pagina.click('#sf-chiedi');
    await G.pagina.waitForSelector('#sf-qr svg', { timeout: 20000 });
    const contenutoG = await G.pagina.$eval('#sf-qr', e => e.dataset.contenuto);
    // F abilita G dall'elenco «In attesa», col codice, dopo «Aggiorna l'elenco»
    // (la pagina di F è già aperta da prima: la richiesta di G non c'era).
    registro.controlla('F: la richiesta di G non c\'è finché non aggiorna', !(await F.pagina.$(`[data-abilita="${contenutoG.split(':')[1]}"]`)));
    await F.pagina.click('#sf-aggiorna');
    const [, impG, codiceG] = contenutoG.split(':');
    await F.pagina.waitForSelector(`[data-abilita="${impG}"]`, { timeout: 20000 });
    const campoG = `[data-codice-di="${impG}"]`;
    // Senza codice: la frase, nessuna richiesta, G resta in attesa.
    const abilitaPrima = chiamate.filter(c => c.azione === 'abilita').length;
    await F.pagina.click(`[data-abilita="${impG}"]`);
    await F.pagina.waitForTimeout(300);
    registro.controlla('«Abilita» senza codice: «Scrivi il codice di 6 caratteri…», G in attesa', /Scrivi il codice di 6 caratteri/.test(await testo(F.pagina, '#sf-esito')) && telefoni.righe.has(`in-attesa|${impG}`), await testo(F.pagina, '#sf-esito'));
    registro.controlla('senza codice: nessun «abilita» al server', chiamate.filter(c => c.azione === 'abilita').length === abilitaPrima);
    // Codice sbagliato: il server rifiuta, con la sua frase.
    await F.pagina.fill(campoG, codiceG === 'AAAAAA' ? 'CCCCCC' : 'AAAAAA');
    await F.pagina.click(`[data-abilita="${impG}"]`);
    await aiuto.attendi(F.pagina, () => /codice_diverso/.test((document.querySelector('#sf-esito') || {}).innerText || ''), 'codice sbagliato rifiutato', 20000);
    registro.controlla('codice sbagliato: «Il codice non è quello della richiesta» (codice_diverso, HTTP 409), G in attesa', /non è quello della richiesta.*codice_diverso, HTTP 409/.test(await testo(F.pagina, '#sf-esito')) && telefoni.righe.has(`in-attesa|${impG}`), await testo(F.pagina, '#sf-esito'));
    // Il codice letto sullo schermo di G, in minuscolo: si accetta.
    await F.pagina.fill(campoG, codiceG.toLowerCase());
    await F.pagina.click(`[data-abilita="${impG}"]`);
    await aiuto.attendi(F.pagina, () => /Giovanni Lippolis/.test((document.querySelector('#sf-abilitati') || {}).innerText || ''), 'G fra gli abilitati', 20000);
    await misura(registro, F.pagina, '09-telefoni-abilitati');
    // Le quattro altezze del controllo del Designer, scritte nel registro.
    const altezze = await F.pagina.evaluate(() => {
      const h = s => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().height) : null; };
      const campo = document.querySelector('.sf-codice-scritto');
      const st = campo ? getComputedStyle(campo) : null;
      return {
        codice: h('.sf-codice-scritto'), abilita: h('[data-abilita]'), revoca: h('[data-revoca]'), aggiorna: h('#sf-aggiorna'),
        bordoCodice: st ? `${st.borderTopWidth} ${st.borderTopColor}` : '', angoliCodice: st ? st.borderTopLeftRadius : '',
      };
    });
    registro.dice('altezze', JSON.stringify(altezze));
    // Il bordo dei campi è `app-bordo-campo` (#7A8794) dalla 0.51.0: 3,67:1 sulla scheda.
    registro.controlla('campo del codice con lo stile dei campi: bordo 2 px #7a8794, angoli 14 px', altezze.bordoCodice === '2px rgb(122, 135, 148)' && altezze.angoliCodice === '14px', `${altezze.bordoCodice} ${altezze.angoliCodice}`);
    const tentativiG = await G.pagina.evaluate(async ({ impA: a, codice }) => {
      const s = await import('./modules/stato-fatture/servizio.js');
      const prova = async (azione, parametri) => { try { await s.chiama(azione, parametri); return 'accettata'; } catch (e) { return `${e.caso} ${e.stato}`; } };
      return { abilita: await prova('abilita', { telefono: a, codice }), revoca: await prova('revoca', { telefono: a }), elenco: await prova('elenco-telefoni', {}) };
    }, { impA, codice: contenutoA.split(':')[2] });
    registro.controlla('G: abilita, revoca ed elenco-telefoni → non_amministratore 403', Object.values(tentativiG).every(v => v === 'non_amministratore 403'), JSON.stringify(tentativiG));
    registro.controlla('A è ancora abilitato dopo i tentativi di G', telefoni.righe.has(`abilitati|${impA}`));
    await G.pagina.goto(app.indirizzo + '/index.html#/impostazioni');
    await G.pagina.waitForSelector('#modulo-impostazioni');
    await G.pagina.waitForTimeout(300);
    registro.controlla('impostazioni di G: nessuna voce «Telefoni abilitati»', !(await G.pagina.$('#sf-voce-telefoni')));

    // --- S dal PC ---------------------------------------------------------------------------------
    registro.titolo('Segreteria dal browser del PC: niente benvenuto, nome «Segreteria»');
    const S = conErrori(await apri(browser, app, flow, { opzioni: { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false } }));
    await aiuto.attendiInstallazione(S.pagina);
    await S.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await S.pagina.waitForSelector('#sf-nome');
    registro.controlla('S: il link apre la richiesta, non il benvenuto', S.pagina.url().endsWith('#/stato-fatture') && !(await S.pagina.$('#modulo-benvenuto')));
    const nomiS = await S.pagina.$$eval('#sf-nome option', o => o.map(x => x.value).filter(Boolean));
    registro.controlla('nomi: gli operatori più Segreteria e Contabilità', nomiS.includes('Segreteria') && nomiS.includes('Contabilità') && nomiS.includes('Paolo Sanzarello'), String(nomiS.length));
    await S.pagina.selectOption('#sf-nome', 'Segreteria');
    await S.pagina.click('#sf-chiedi');
    await S.pagina.waitForSelector('#sf-qr svg', { timeout: 20000 });
    const qrS = await leggiQrDalloSchermo(S.pagina);
    registro.controlla('QR sullo schermo del PC leggibile', qrS.testo === await S.pagina.$eval('#sf-qr', e => e.dataset.contenuto), `${qrS.pxModulo.toFixed(1)} px per modulo`);
    await S.pagina.screenshot({ path: path.join(CARTELLA, '10-pc-segreteria-qr.png'), fullPage: false });
    const rigaS = [...telefoni.righe.values()].find(r => r.Nome === 'Segreteria');
    registro.controlla('nella tabella: «Segreteria» in attesa', rigaS && rigaS.partizione === 'in-attesa');
    const operatori = fs.readFileSync(path.join(__dirname, '..', 'core', 'operatori.js'), 'utf8');
    registro.controlla('l\'elenco degli operatori dell\'app non cambia (né Segreteria né Contabilità)', !/Segreteria|Contabilit/.test(operatori));

    // --- §6.2 revoca ---------------------------------------------------------------------------
    registro.titolo('§6.2 F revoca A: A cerca e riceve 403, la tessera sparisce');
    await F.pagina.click('#sf-aggiorna');
    const revocaA =`[data-revoca="${impA}"]`;
    await F.pagina.waitForSelector(revocaA, { timeout: 20000 });
    await F.pagina.click(revocaA);
    registro.controlla('primo tocco su «Revoca»: chiede conferma, A ancora abilitato', (await F.pagina.$eval(revocaA, b => b.textContent)) === 'Conferma la revoca' && telefoni.righe.has(`abilitati|${impA}`));
    await F.pagina.click(revocaA);
    await aiuto.attendi(F.pagina, () => /accesso revocato/.test((document.querySelector('#sf-esito') || {}).innerText || ''), 'revoca confermata', 20000);
    const rigaA = telefoni.righe.get(`revocati|${impA}`);
    registro.controlla('A in `revocati` con la data, la riga non è cancellata', rigaA && rigaA.Revocato && rigaA.Nome === 'Maurizio Lando' && !telefoni.righe.has(`abilitati|${impA}`));
    // A ha ancora la ricerca aperta: si passa dalla home per riaprire il modulo.
    await A.pagina.goto(app.indirizzo + '/index.html#/home');
    await A.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await A.pagina.waitForSelector('#sf-richiesta', { timeout: 20000 });
    registro.controlla('A riaperto: «revocato» e la richiesta, non la ricerca', /revocato/.test(await testo(A.pagina, '#sf-esito')));
    const cercaA = await A.pagina.evaluate(async () => {
      const s = await import('./modules/stato-fatture/servizio.js');
      try { await s.chiama('cerca', { cantiere: 'MNG' }); return 'risposta'; } catch (e) { return `${e.caso} ${e.stato}`; }
    });
    registro.controlla('A revocato: `cerca` → non_abilitato 403', cercaA === 'non_abilitato 403', cercaA);
    const tA2 = await tessere(A.pagina, app);
    registro.controlla('A revocato: nessuna tessera in home', !tA2.includes('#/stato-fatture'), tA2.join(' '));

    // --- frasi e firma ------------------------------------------------------------------------
    registro.titolo('Ogni esito della funzione ha la sua frase; la stringa firmata è la stessa');
    const sorgente = fs.readFileSync(path.join(base, 'src', 'stato-fatture.js'), 'utf8');
    // Le cause della lista stanno in `causaErroreLista` (lista-stato-fatture.js).
    const sorgenteLista = fs.readFileSync(path.join(base, 'src', 'lista-stato-fatture.js'), 'utf8');
    const corpoCausa = (/export function causaErroreLista[\s\S]*?\n\}/.exec(sorgenteLista) || [''])[0];
    const esiti = [...new Set([
      ...[...sorgente.matchAll(/esito: '([a-z_]+)'/g)].map(m => m[1]),
      ...[...corpoCausa.matchAll(/return '([a-z_]+)'/g)].map(m => m[1]),
    ])].filter(e => !['ok', 'in_attesa'].includes(e) && !e.startsWith('gia_'));
    const frasi = await A.pagina.evaluate(async () => Object.keys((await import('./modules/stato-fatture/servizio.js')).FRASI));
    const senza = esiti.filter(e => !frasi.includes(e));
    registro.controlla(`${esiti.length} esiti di rifiuto della funzione, tutti con la loro frase`, esiti.length >= 20 && senza.length === 0, senza.join(', '));
    // L'alfabeto del codice vive in due copie (funzioni e app): devono essere
    // quello scritto qui, e il codice generato deve starci dentro.
    const alfaFunzioni = sfMod.ALFABETO_CODICE;
    const alfaApp = await A.pagina.evaluate(async () => (await import('./modules/stato-fatture/firma.js')).ALFABETO_CODICE);
    const generati = Array.from({ length: 2000 }, () => sfMod.nuovoCodice()).join('');
    registro.controlla('alfabeto del codice uguale in funzioni e app, senza 0 O 1 I L 8 B', alfaFunzioni === alfaApp && CODICE_RE.test(alfaFunzioni.slice(0, 6)) && !/[0O1IL8B]/.test(alfaFunzioni) && [...alfaFunzioni].every(c => CODICE_RE.test(c.repeat(6))), `${alfaFunzioni} | ${alfaApp}`);
    registro.controlla('2.000 codici generati: nessun 0 O 1 I L 8 B', !/[0O1IL8B]/.test(generati) && new Set(generati).size === alfaFunzioni.length, String(new Set(generati).size));
    registro.controlla('le quattro cause della lista ci sono tutte', ['lista_campi_mancanti', 'lista_soglia', 'lista_non_trovata', 'lista_accesso_negato'].every(e => esiti.includes(e)), esiti.join(','));
    // Azure davanti alla funzione: 401 (chiave `?code=` rifiutata) e 404
    // (funzione non pubblicata) arrivano senza JSON, e hanno la loro frase.
    const senzaJson = {};
    for (const [stato, corpo] of [[401, ''], [404, '<html>Not Found</html>']]) {
      await F.pagina.route('**/stato-fatture**', r => r.fulfill({ status: stato, contentType: 'text/html', body: corpo }));
      senzaJson[stato] = await F.pagina.evaluate(async () => {
        const s = await import('./modules/stato-fatture/servizio.js');
        try { await s.chiama('stato'); return 'risposta'; } catch (e) { return s.fraseDi(e); }
      });
      await F.pagina.unroute('**/stato-fatture**');
    }
    registro.dice('senza JSON', JSON.stringify(senzaJson));
    registro.controlla('401 senza JSON: «ha rifiutato l\'indirizzo» (chiave_funzione_rifiutata)', /rifiutato l'indirizzo.*chiave_funzione_rifiutata, HTTP 401/.test(senzaJson[401]), senzaJson[401]);
    registro.controlla('404 senza JSON: «non ha ancora lo Stato fatture» (funzione_assente)', /non ha ancora lo Stato fatture.*funzione_assente, HTTP 404/.test(senzaJson[404]), senzaJson[404]);
    const casi = [
      { azione: 'cerca', impronta: 'x'.repeat(43), istante: 1, nonce: 'n'.repeat(16), parametri: { stato: 'Chiedere a Contabilità', cantiere: 'SNZ2.1', fornitore: "L'Edile" } },
      { azione: 'chiedi', impronta: 'y'.repeat(43), istante: 1764800000000, nonce: 'm'.repeat(20), parametri: { nome: 'Contabilità', idDispositivo: 'abc-12345' } },
      { azione: 'stato', impronta: 'z'.repeat(43), istante: 2, nonce: 'o'.repeat(16) },
      { azione: 'cerca', impronta: 'x'.repeat(43), istante: 3, nonce: 'p'.repeat(16), parametri: { continua: 'Paged=TRUE&p_DataFattura=2026-12-02T12:00:00Z&p_ID=7', cantiere: 'MNG' } },
    ];
    const nellApp = await A.pagina.evaluate(async c => { const f = await import('./modules/stato-fatture/firma.js'); return c.map(f.testoDaFirmare); }, casi);
    const nelleFunzioni = casi.map(sfMod.testoDaFirmare);
    registro.controlla(`stringa firmata uguale in app e funzioni (${casi.length} casi)`, JSON.stringify(nellApp) === JSON.stringify(nelleFunzioni), nellApp[0]);

    // --- console --------------------------------------------------------------------------------
    // Le risposte 401/403/502 provocate apposta e il server spento lasciano in
    // console la riga di rete del browser: non sono errori dell'app.
    for (const errori of tuttiGliErrori) registro.controllaConsole(errori, ['Failed to load resource', 'net::ERR']);
    for (const t of [P, F, A, G, S]) await t.contesto.close();
  },
};
