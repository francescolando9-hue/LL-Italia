/// Il modulo Stato fatture (dalla 0.50.0, specifica 0.50.0 §6). Dalla 0.57.0
// (specifica identità §5 e §6) la richiesta è la registrazione del dispositivo
// e l'abilitazione si fa dal gestionale: chi legge lo decide il modulo «Stato
// fatture» della persona assegnata.
//
// Il flow finto risponde con le funzioni VERE (funzioni/src/stato-fatture.js e
// accesso.js, sulla stessa identità) su tabelle in memoria e sulla lista finta
// di 6.000 righe inventate (funzioni/collaudi/lista-finta.js), che fa la soglia
// delle 5.000 come SharePoint. Le chiavi dei telefoni sono quelle vere di
// WebCrypto dei browser del collaudo; nessuna chiave su disco.
//
// Dispositivi: P (Paolo, mai registrato), F (Francesco, amministratore), A
// (Maurizio), G (Giovanni), S (Alessia della Segreteria, browser del PC a
// 1280×800).
//
// PREVISIONE, scritta prima di girarlo (0.57.0):
//  §6.1  P: home con 3 tessere e nessuna «Stato fatture», nelle impostazioni
//        «Questo dispositivo» non registrato e niente «Gestione», 0 richieste
//        alle funzioni all'avvio, nessuna chiave creata; dal link arriva a
//        `#/registrazione?da=stato-fatture`, senza tendina dei nomi; dopo la
//        richiesta `cerca` dà `non_abilitato` (403) e la tessera non c'è;
//  F     si registra, il PC 24/7 lo mette fra gli amministratori (scorta), si
//        abilita da solo dal gestionale come Francesco Lando e cerca;
//  §6.2  A si registra (QR LLID1 e codice a video), F inquadra il QR dello
//        schermo di A (letto dai PIXEL col lettore indipendente
//        collaudi/qr-lettore.js), sceglie Maurizio Lando e abilita; A registrato
//        senza tessera finché F non gli accende lo Stato fatture («Salvato»);
//        poi A cerca MNG → 50 righe, «Altre» → 100, «Lista aggiornata il
//        02/12/2026 21:00», totale in euro; F revoca (due tocchi): A torna alla
//        registrazione, `cerca` → 403, la tessera sparisce;
//  §6.3  G, abilitato ma non amministratore: `abilita`, `revoca`,
//        `elenco-telefoni` dello Stato fatture ed `elenco`, `revoca` di
//        `accesso` → `non_amministratore`; G non ha «Gestione» nelle
//        impostazioni e #/gestione gli dice «Solo chi amministra»;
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
//  in più (dalla 0.58.0: col server spento e la rete accesa «il server non si
//  raggiunge», non più «Serve la connessione.»): senza rete «Serve la connessione.» e niente di
//  più; ogni esito della funzione ha la sua frase; la stringa firmata è uguale
//  nell'app e nelle funzioni; S dal PC si registra senza passare dal benvenuto
//  e, assegnata ad Alessia (Segreteria), firma con quel nome.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');
const { leggiQrDalloSchermo: leggiQrSchermo } = require('./qr-lettore');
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
  // Si ricarica: con lo stesso indirizzo la home resterebbe quella disegnata
  // prima, e si conterebbero le tessere vecchie (come nel 49).
  await p.goto(app.indirizzo + '/index.html#/home');
  await p.reload();
  await p.waitForSelector('.griglia-moduli');
  return p.$$eval('.griglia-moduli .tessera', t => t.map(a => a.getAttribute('href')));
}

// Il QR a video, campionato dai pixel dello schermo, e letto (collaudi/qr-lettore.js).
const leggiQrDalloSchermo = (p, dove = '#reg-qr') => leggiQrSchermo(p, dove);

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
  nome: 'Stato fatture: registrazione e gestionale, abilitazione col QR, ricerca a pagine, niente copie',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const sfMod = await imp('src/stato-fatture.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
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
    // Dalla 0.57.0 i telefoni sono i dispositivi dell'identità, condivisa con la
    // funzione `accesso` (registrazione e gestionale).
    const identita = idMod.creaIdentita({
    personeIniziali: (await import(require('url').pathToFileURL(require('path').join(__dirname, '..', 'funzioni', 'collaudi', 'persone-della-semina.js')).href)).PERSONE_DELLA_SEMINA,
      dispositivi: telefoni, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), nonce,
    });
    const sf = sfMod.creaStatoFatture({
      telefoni, identita, lista, token: TOKEN, nonce,
      registra: (passo, e) => registroFunzioni.push(`${passo}: ${e && e.message}`),
      accesso: t => accessi.push(t),
    });
    const acc = creaAccesso({ identita, token: TOKEN });
    const chiamate = [];
    const chiamateAccesso = [];
    let ritardoCerca = 0;
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/stato-fatture')) {
        if (ritardoCerca && dati && dati.azione === 'cerca') await new Promise(r => setTimeout(r, ritardoCerca));
        chiamate.push({ azione: dati && dati.azione, impronta: dati && dati.impronta });
        return sf.gestisci(dati);
      }
      if (url.startsWith('/accesso')) {
        chiamateAccesso.push(dati && dati.azione);
        return acc.gestisci(dati);
      }
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const tuttiGliErrori = [];
    const conErrori = t => { tuttiGliErrori.push(t.errori); return t; };

    // --- §6.1 P, che non ha mai chiesto ------------------------------------------------
    registro.titolo('§6.1 Un telefono non abilitato non vede niente, e la funzione gli dice 403');
    const P = conErrori(await apri(browser, app, flow, { autore: 'Paolo Sanzarello' }));
    await aiuto.attendiInstallazione(P.pagina);
    const tP = await tessere(P.pagina, app);
    registro.controlla('home di P: 3 tessere, nessuna «Stato fatture»', tP.length === 3 && !tP.includes('#/stato-fatture'), tP.join(' '));
    // Fino alla 0.66.4 l'elenco delle segnalazioni lo leggeva la Home del
    // telefono, e P finiva fra i «senza registrazione» (parte «Interruttore»).
    // Dalla 0.66.5 la Home del telefono non legge niente: P apre le Segnalazioni.
    await P.pagina.goto(app.indirizzo + '/index.html#/segnalazioni');
    await aiuto.attendi(P.pagina, () => /aggiornato/.test((document.querySelector('#segn-lettura') || {}).innerText || ''), 'elenco di P letto', 20000).catch(() => {});
    await P.pagina.goto(app.indirizzo + '/index.html#/impostazioni');
    await P.pagina.waitForSelector('#questo-dispositivo');
    await P.pagina.waitForTimeout(300);
    // Dalla 0.57.0 (specifica identità §5) niente voce dello Stato fatture, niente
    // «Gestione» per chi non amministra; dalla 0.62.0 (momento 2) il non
    // registrato vede «Collega questo dispositivo».
    registro.controlla('impostazioni di P: «Non registrato» e «Collega questo dispositivo», niente «Gestione» né «Telefoni abilitati»',
      /Non registrato/.test(await testo(P.pagina, '#questo-dispositivo')) && (await testo(P.pagina, '#vai-collega')) === 'Collega questo dispositivo' && !(await P.pagina.$('#riquadro-gestione')) && !/Telefoni abilitati/.test(await testo(P.pagina, '#vista')), await testo(P.pagina, '#questo-dispositivo'));
    registro.controlla('all\'avvio di P: 0 richieste allo Stato fatture e ad «accesso»', chiamate.length === 0 && chiamateAccesso.length === 0, `${chiamate.length} + ${chiamateAccesso.length}`);
    const dbP = await P.pagina.evaluate(async () => (await indexedDB.databases()).map(d => d.name));
    registro.controlla('P: nessuna chiave creata (database del dispositivo non aperto)', !dbP.includes('llitalia-dispositivo'), dbP.join(', '));
    await P.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await P.pagina.waitForSelector('#reg-chiedi');
    registro.controlla('dal link P arriva alla registrazione, con l\'avviso dello Stato fatture', P.pagina.url().endsWith('#/registrazione?da=stato-fatture') && /Per lo Stato fatture registra questo dispositivo/.test(await testo(P.pagina, '#reg-da-stato-fatture')), P.pagina.url());
    // Il nome del dispositivo si scrive (niente tendina dei nomi delle persone):
    // «Chiedi la registrazione» fermo sotto i 3 caratteri.
    registro.controlla('nessuna tendina dei nomi; «Chiedi la registrazione» fermo a campo vuoto', !(await P.pagina.$('#vista select')) && await P.pagina.$eval('#reg-chiedi', b => b.disabled));
    await P.pagina.fill('#reg-nome', 'Te');
    registro.controlla('2 caratteri: ancora fermo', await P.pagina.$eval('#reg-chiedi', b => b.disabled));
    await P.pagina.fill('#reg-nome', 'Telefono di prova P');
    registro.controlla('scritto il nome, «Chiedi la registrazione» si accende', !(await P.pagina.$eval('#reg-chiedi', b => b.disabled)));
    await P.pagina.click('#reg-chiedi');
    await P.pagina.waitForSelector('#reg-qr svg', { timeout: 20000 });
    const cercaP = await P.pagina.evaluate(async () => {
      const s = await import('./modules/stato-fatture/servizio.js');
      try { await s.chiama('cerca', { cantiere: 'MNG' }); return 'risposta'; } catch (e) { return `${e.caso} ${e.stato}`; }
    });
    registro.controlla('P in attesa: `cerca` → non_abilitato, HTTP 403', cercaP === 'non_abilitato 403', cercaP);
    const tP2 = await tessere(P.pagina, app);
    registro.controlla('P in attesa: ancora nessuna tessera', !tP2.includes('#/stato-fatture'), tP2.join(' '));

    // --- F, l'amministratore --------------------------------------------------------------
    registro.titolo('Francesco si registra, il PC 24/7 lo mette fra gli amministratori, e si abilita dal gestionale');
    const F = conErrori(await apri(browser, app, flow, { autore: 'Francesco Lando', lettore: true }));
    await aiuto.attendiInstallazione(F.pagina);
    await F.pagina.goto(app.indirizzo + '/index.html#/registrazione');
    await F.pagina.waitForSelector('#reg-chiedi');
    await F.pagina.fill('#reg-nome', 'Telefono di prova F');
    await F.pagina.click('#reg-chiedi');
    await F.pagina.waitForSelector('#reg-qr svg', { timeout: 20000 });
    const [, impF, codiceF] = (await F.pagina.$eval('#reg-qr', e => e.dataset.contenuto)).split(':');
    registro.controlla('l\'impronta di F è nella tabella, partizione in-attesa', telefoni.righe.has(`in-attesa|${impF}`));
    identita.scorta.add(impF);
    await F.pagina.evaluate(async () => (await import('./core/accesso.js')).ricontrollaAccesso({ forza: true }));
    await F.pagina.goto(app.indirizzo + '/index.html#/gestione');
    // Il dispositivo di scorta in attesa vale abilitato: per il server è già
    // dentro, e nel gestionale sta fra i «Dispositivi da assegnare», non fra le
    // richieste (niente codice da rileggere su sé stesso).
    await F.pagina.waitForSelector(`[data-assegna="${impF}"]`, { timeout: 20000 });
    registro.controlla('F di scorta: fra i «Dispositivi da assegnare», non fra le richieste', !(await F.pagina.$(`[data-richiesta="${impF}"]`)) && /^[A-Z2-9]{6}$/.test(codiceF));
    await F.pagina.selectOption(`[data-assegna-a="${impF}"]`, 'francesco-lando');
    await F.pagina.click(`[data-assegna="${impF}"]`);
    await aiuto.attendi(F.pagina, i => !document.querySelector(`[data-assegna="${i}"]`) && Boolean(document.querySelector('#g-richieste')), 'F assegnato', 20000, impF);
    const rigaF = [...telefoni.righe.values()].find(r => r.impronta === impF);
    registro.controlla('F assegnato a Francesco Lando', Boolean(rigaF) && rigaF.Persona === 'francesco-lando', JSON.stringify(rigaF && { p: rigaF.partizione, persona: rigaF.Persona }));
    await F.pagina.evaluate(async () => (await import('./core/accesso.js')).ricontrollaAccesso({ forza: true }));
    await F.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await F.pagina.waitForSelector('#sf-cerca', { timeout: 20000 });
    registro.controlla('F, amministratore con lo Stato fatture acceso, entra nella ricerca', true);
    await F.pagina.goto(app.indirizzo + '/index.html#/impostazioni');
    await F.pagina.waitForSelector('#riquadro-gestione', { timeout: 10000 }).catch(() => {});
    registro.controlla('impostazioni di F: «Questo dispositivo è di Francesco Lando» e il riquadro «Gestione»',
      Boolean(await F.pagina.$('#riquadro-gestione')) && /Questo dispositivo è di Francesco Lando/.test(await testo(F.pagina, '#dispositivo-di')), await testo(F.pagina, '#dispositivo-di'));
    await misura(registro, F.pagina, '06-impostazioni-di-francesco', { ambito: null });

    // --- §6.2 A chiede, F inquadra e abilita ---------------------------------------------------
    registro.titolo('§6.2 A si registra, F inquadra il QR dallo schermo di A, abilita e accende lo Stato fatture; A cerca');
    const A = conErrori(await apri(browser, app, flow, { autore: 'Maurizio Lando' }));
    await aiuto.attendiInstallazione(A.pagina);
    await A.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await A.pagina.waitForSelector('#reg-chiedi');
    await misura(registro, A.pagina, '01-registra-questo-dispositivo', { ambito: null });
    await A.pagina.fill('#reg-nome', 'Telefono di prova A');
    await A.pagina.click('#reg-chiedi');
    await A.pagina.waitForSelector('#reg-qr svg', { timeout: 20000 });
    registro.controlla('A: «Fai inquadrare a Francesco» e il codice', /Fai inquadrare a Francesco/.test(await testo(A.pagina, '#registrazione')) && CODICE_RE.test(await testo(A.pagina, '#reg-codice')), await testo(A.pagina, '#reg-codice'));
    const contenutoA = await A.pagina.$eval('#reg-qr', e => e.dataset.contenuto);
    // Il QR si legge dai pixel nei DUE temi: nero su bianco, col suo margine
    // bianco, anche con la pagina blu-notte (capitolo «App di cantiere», «QR»).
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
        // Capitolo «QR»: 8 px per modulo dove entra, altrimenti il più grande che
        // entra (33 moduli + 4 di margine per lato = 41 nella larghezza del riquadro).
        const utile = await A.pagina.$eval('#reg-qr', e => e.getBoundingClientRect().width);
        const atteso = Math.min(8, utile / 41) - 0.1;
        registro.controlla(`§6.9 a ${w}×${h}, tema ${tema}, il modulo del QR è di ${Math.min(8, utile / 41).toFixed(2)} px (8 dove entra, altrimenti il più grande che entra su ${Math.round(utile)} px)`, lettura.pxModulo >= atteso, `${lettura.pxModulo.toFixed(2)} px, atteso ≥ ${atteso.toFixed(2)}`);
        registro.controlla(`§6.9 a ${w}×${h}, tema ${tema}, zona bianca attorno al QR ≥ 4 moduli per lato (tolleranza: un pixel di bordo sfumato)`, lettura.margineModuli >= 3.85, `${(lettura.margineModuli || 0).toFixed(2)} moduli`);
      }
      const riquadro = await A.pagina.$eval('#reg-qr', e => ({ fondo: getComputedStyle(e).backgroundColor, pagina: getComputedStyle(document.body).backgroundColor }));
      registro.controlla(`il riquadro del QR resta bianco col tema ${tema} (pagina ${riquadro.pagina})`, riquadro.fondo === 'rgb(255, 255, 255)', riquadro.fondo);
    }
    await A.pagina.evaluate(() => window.temaApp.imposta('chiaro'));
    await A.pagina.setViewportSize({ width: 390, height: 844 });
    registro.controlla('il QR porta solo prefisso, impronta e codice', new RegExp(`^LLID1:[A-Za-z0-9_-]{43}:${CODICE_RE.source.slice(1)}`).test(contenutoA), contenutoA);
    await misura(registro, A.pagina, '02-qr-fai-inquadrare-a-francesco', { ambito: null });
    const lettoDaA = (await leggiQrDalloSchermo(A.pagina)).testo;
    const [, impA, codiceA] = contenutoA.split(':');

    await F.pagina.goto(app.indirizzo + '/index.html#/gestione');
    await F.pagina.waitForSelector(`[data-richiesta="${impA}"]`, { timeout: 20000 });
    const attesa = await testo(F.pagina, '#g-richieste');
    registro.controlla('F: fra le richieste «Telefono di prova A», e non F', attesa.includes('Telefono di prova A') && !attesa.includes('Telefono di prova F'), attesa.replace(/\s+/g, ' ').slice(0, 160));
    // Il codice lo legge Francesco sullo schermo di A: né a video né nella
    // pagina di F (attributi compresi) deve arrivare dal server.
    registro.controlla('F: il codice di A non arriva dal server (né a video né nella pagina)', !(await F.pagina.content()).includes(codiceA), codiceA);
    await F.pagina.evaluate(t => { window.__qrDaLeggere = t; }, lettoDaA);
    await F.pagina.click('#g-inquadra');
    await F.pagina.waitForSelector(`[data-richiesta="${impA}"] .codice-letto`, { timeout: 20000 });
    const trovato = await testo(F.pagina, `[data-richiesta="${impA}"]`);
    registro.controlla('letto il QR: la riga di A col codice letto e «Richiesta trovata»', trovato.includes(codiceA) && /Richiesta trovata/.test(await testo(F.pagina, '#g-esito-qr')), trovato.replace(/\s+/g, ' '));
    registro.controlla('fotocamera chiusa dopo la lettura', await F.pagina.$eval('#g-lettore', e => e.classList.contains('nascosto')));
    // Senza persona non si abilita: la frase sotto la riga, nessuna richiesta.
    const abilitaPrima = chiamateAccesso.filter(a => a === 'abilita').length;
    await F.pagina.click(`[data-abilita="${impA}"]`);
    registro.controlla('«Abilita» senza persona: «Scegli la persona.», nessun «abilita» al server', /Scegli la persona\./.test(await testo(F.pagina, `[data-richiesta="${impA}"] .g-esito-riga`)) && chiamateAccesso.filter(a => a === 'abilita').length === abilitaPrima);
    await F.pagina.selectOption(`[data-persona-di="${impA}"]`, 'maurizio-lando');
    await misura(registro, F.pagina, '05-dispositivo-inquadrato', { ambito: null });
    await F.pagina.click(`[data-abilita="${impA}"]`);
    await aiuto.attendi(F.pagina, i => !document.querySelector(`[data-richiesta="${i}"]`), 'A abilitato', 20000, impA);
    registro.controlla('A in `abilitati`, assegnato a Maurizio Lando, non più in attesa', telefoni.righe.has(`abilitati|${impA}`) && !telefoni.righe.has(`in-attesa|${impA}`) && (telefoni.righe.get(`abilitati|${impA}`) || {}).Persona === 'maurizio-lando');

    // Maurizio parte «come oggi» (Bolle, Foto, Segnalazioni): Francesco gli
    // accende lo Stato fatture dalla sua scheda, al tocco.
    await A.pagina.click('#reg-controlla');
    await A.pagina.waitForSelector('#reg-fatto', { timeout: 20000 });
    registro.controlla('A: «Fatto: questo dispositivo è di Maurizio Lando.»', /Fatto: questo dispositivo è di Maurizio Lando\./.test(await testo(A.pagina, '#reg-fatto')));
    const tA0 = await tessere(A.pagina, app);
    registro.controlla('A registrato con lo Stato fatture spento: nessuna tessera', !tA0.includes('#/stato-fatture'), tA0.join(' '));
    await F.pagina.click('details[data-apri="maurizio-lando"] > summary');
    const casella = 'details[data-apri="maurizio-lando"] input[data-gruppo="moduli"][data-chiave="stato-fatture"]';
    await F.pagina.waitForSelector(casella, { timeout: 10000 });
    await F.pagina.click(`${casella} + .g-nome`);
    await aiuto.attendi(F.pagina, () => {
      const s = document.querySelector('details[data-apri="maurizio-lando"] [data-riga="moduli-stato-fatture"] .g-salvato');
      return Boolean(s && !s.classList.contains('nascosto'));
    }, '«Salvato» accanto allo Stato fatture', 20000);
    registro.controlla('F accende lo Stato fatture a Maurizio: «Salvato»', await F.pagina.$eval(casella, c => c.checked));
    await misura(registro, F.pagina, '09-persona-aperta', { ambito: null });
    const statoA = await A.pagina.evaluate(async () => { const a = await import('./core/accesso.js'); await a.ricontrollaAccesso({ forza: true }); return a.statoAccesso(); });
    registro.dice('stato di A dopo il ricontrollo', JSON.stringify({ statoFatture: statoA.statoFatture, moduli: statoA.moduli, registrato: statoA.registrato }));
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
        // Il fondo visibile: sopra la barra fissa in basso, se c'è.
        const barre = [...document.querySelectorAll('body *')].filter(e => {
          const st = getComputedStyle(e);
          const b = e.getBoundingClientRect();
          return (st.position === 'fixed' || st.position === 'sticky') && b.height > 0 && b.bottom >= window.innerHeight - 1 && b.top > window.innerHeight / 2;
        });
        const fondo = Math.min(window.innerHeight, ...barre.map(e => e.getBoundingClientRect().top));
        return { scrollY: Math.round(window.scrollY), primaRiga: Math.round(r.top), fineRiga: Math.round(r.bottom), fondo: Math.round(fondo), alto: window.innerHeight };
      });
      scorrimento.push({ w, h, ...s });
      // Criterio del Responsabile App (09/12/2026): il titolo di pagina resta, e
      // dopo «Cerca» la prima fattura si vede INTERA senza scorrere (prima: «nella
      // metà alta», che col titolo e il conteggio non regge più e non serve).
      registro.controlla(`dopo «Cerca» a ${w}×${h} la prima fattura si vede intera senza scorrere`, s.scrollY === 0 && s.primaRiga >= 0 && s.fineRiga <= s.fondo, JSON.stringify(s));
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
      return { righe: righe.length, con: con.length, misure, riga: riga ? riga.textContent : '', dopoConta: Boolean(conta && riga && (conta.nextElementSibling === riga || (conta.nextElementSibling.id === 'sf-prime' && conta.nextElementSibling.nextElementSibling === riga))), prime: (document.querySelector('#sf-prime:not(.nascosto)') || { textContent: '' }).textContent.trim() };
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
    // R56 (prova a occhi nuovi, 2° giro): «Pagata pagata il …» → «Pagata il …».
    registro.controlla('una riga pagata dice «Pagata il …», senza la parola doppia (R56)', /Pagata il \d{2}\/\d{2}\/\d{4}/.test(pagata.replace(/\s+/g, ' ')) && !/pagata\s+pagata/i.test(pagata), pagata.replace(/\s+/g, ' '));
    registro.controlla('SF11: sotto «50 fatture», «Sono le prime 50: restringi la ricerca.»', apriFattura.prime === 'Sono le prime 50: restringi la ricerca.', apriFattura.prime);
    await A.pagina.click('#sf-altre');
    await aiuto.attendi(A.pagina, () => document.querySelectorAll('#sf-elenco .sf-riga').length === 100, '100 righe dopo «Altre»', 20000);
    righe = await A.pagina.$$eval('#sf-elenco .sf-riga', r => r.length);
    registro.controlla('«Altre»: 100 righe', righe === 100, String(righe));
    await A.pagina.$eval('#sf-risultati', e => e.scrollIntoView({ block: 'start' }));
    await misura(registro, A.pagina, '04-risultati');

    // --- 0.58.1: il menù Stato con sei scelte; «Scaduta» comprende «Scaduta,
    // autorizzata» anche alla seconda pagina (filtro in OR sul server, funzioni
    // vere e lista finta di 6.000 righe); un valore fuori dalle scelte ha la sua frase.
    registro.titolo('0.58.1 Menù Stato a sei scelte; «Scaduta» comprende «Scaduta, autorizzata» anche dopo «Altre»');
    await tornaAllaRicerca(A.pagina, 'stato');
    const menu0581 = await A.pagina.$$eval('#sf-stato option', o => o.map(x => [x.value, x.textContent.trim()]));
    registro.dice('menù Stato', JSON.stringify(menu0581));
    registro.controlla('il menù Stato ha le 6 scelte nell’ordine: Tutti gli stati, Da pagare, Autorizzata ancora da pagare, Scaduta, Pagata, Nota di credito', JSON.stringify(menu0581) === JSON.stringify([
      ['', 'Tutti gli stati'], ['Da pagare', 'Da pagare'], ['Autorizzata, ancora da pagare', 'Autorizzata, ancora da pagare'],
      ['Scaduta', 'Scaduta'], ['Pagata', 'Pagata'], ['Nota di credito', 'Nota di credito'],
    ]), JSON.stringify(menu0581));
    await A.pagina.selectOption('#sf-cantiere', '');
    await A.pagina.selectOption('#sf-stato', 'Scaduta');
    await A.pagina.click('#sf-cerca');
    await A.pagina.waitForSelector('#sf-elenco .sf-riga', { timeout: 20000 });
    await A.pagina.click('#sf-altre');
    await aiuto.attendi(A.pagina, () => document.querySelectorAll('#sf-elenco .sf-riga').length > 50, 'la seconda pagina di «Scaduta»', 20000);
    const scadute = await A.pagina.evaluate(() => {
      const stati = [...document.querySelectorAll('#sf-elenco .sf-riga .sf-stato')].map(s => s.textContent.trim());
      const conta = a => a.reduce((o, x) => ({ ...o, [x]: (o[x] || 0) + 1 }), {});
      return { prima: conta(stati.slice(0, 50)), seconda: conta(stati.slice(50)), fascia: [...document.querySelectorAll('.sf-etichetta-testo')].map(e => e.textContent.trim()) };
    });
    registro.dice('«Scaduta», pagina per pagina', JSON.stringify(scadute));
    const solo = o => Object.keys(o).every(k => k === 'Scaduta' || k === 'Scaduta, autorizzata');
    registro.controlla('«Scaduta», prima pagina: solo scadute, delle due parole', solo(scadute.prima) && scadute.prima.Scaduta > 0 && scadute.prima['Scaduta, autorizzata'] > 0, JSON.stringify(scadute.prima));
    registro.controlla('«Scaduta», seconda pagina («Altre»): ancora le due parole e nient’altro', solo(scadute.seconda) && scadute.seconda.Scaduta > 0 && scadute.seconda['Scaduta, autorizzata'] > 0, JSON.stringify(scadute.seconda));
    registro.controlla('la fascia dice «Scaduta»', scadute.fascia.includes('Scaduta'), JSON.stringify(scadute.fascia));
    // Un valore che non è più una scelta (un'app vecchia, un link vecchio): la frase del caso.
    const fuoriScelta = await A.pagina.evaluate(async () => {
      const s = await import('./modules/stato-fatture/servizio.js');
      try { await s.chiama('cerca', { stato: 'Annullata' }); return 'risposta'; } catch (e) { return `${e.caso} | ${s.fraseDi(e)}`; }
    });
    registro.dice('stato «Annullata» chiesto a mano', fuoriScelta);
    registro.controlla('un valore fuori dalle scelte: «stato_non_filtrabile» con la sua frase, non un errore generico', /^stato_non_filtrabile \| Questo stato non si sceglie più/.test(fuoriScelta), fuoriScelta);
    // L'app mostra le sue scelte anche se il server manda la lista intera (un server non aggiornato).
    const daServerVecchio = await A.pagina.evaluate(async () => {
      const m = await import('./modules/stato-fatture/servizio.js');
      return typeof m.statiDelMenu === 'function' ? m.statiDelMenu({ stati: ['Pagata', 'Autorizzata, ancora da pagare', 'Da pagare', 'Scaduta', 'Scaduta, autorizzata', 'Nota di credito', 'Annullata', 'Nulla da pagare', 'Fuori da Matrix', 'Chiedere a Contabilità'] }) : 'manca statiDelMenu';
    });
    registro.controlla('coi 10 valori della lista dal server, il menù resta di 5 scelte nell’ordine', JSON.stringify(daServerVecchio) === JSON.stringify(['Da pagare', 'Autorizzata, ancora da pagare', 'Scaduta', 'Pagata', 'Nota di credito']), JSON.stringify(daServerVecchio));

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
      // lasciata a metà andando in home e quella che la rifà; dalla 0.58.1
      // «Scaduta» e la sua seconda pagina (lo stato fuori dalle scelte è rifiutato
      // prima del registro).
      accessi.length === 10 && accessi[0] === `cerca impronta=${impA} nome="Telefono di prova A" persona="Maurizio Lando" filtri={"cantiere":"MNG"}` && !accessi.join('').includes('Fornitore'), accessi.join(' | '));

    // Fornitore e stato.
    await tornaAllaRicerca(A.pagina);
    await A.pagina.selectOption('#sf-cantiere', '');
    await A.pagina.fill('#sf-fornitore', 'Fo');
    await A.pagina.click('#sf-cerca');
    registro.controlla('fornitore di 2 lettere: «almeno 3 lettere», nessuna richiesta', /almeno 3 lettere/.test(await testo(A.pagina, '#sf-esito')));
    // Dalla 0.58.0 un pezzo del nome, in mezzo e in maiuscolo, trova lo stesso.
    await A.pagina.fill('#sf-fornitore', 'PROVA 01');
    await A.pagina.selectOption('#sf-stato', 'Da pagare');
    // Dalla 0.51.0 il modulo di ricerca non ha elenco sotto: l'attesa riguarda la risposta nuova.
    await A.pagina.click('#sf-cerca');
    await aiuto.attendi(A.pagina, () => /fattur/.test((document.querySelector('#sf-conta') || {}).innerText || ''), 'risultati per fornitore', 20000);
    const perFornitore = await A.pagina.$$eval('#sf-elenco .sf-riga', r => r.map(x => x.innerText));
    registro.controlla('fornitore «PROVA 01» (pezzo in mezzo al nome) e Da pagare: solo righe che tornano', perFornitore.length > 0 && perFornitore.every(t => /Fornitore di prova 01\d/.test(t) && /Da pagare/.test(t)), String(perFornitore.length));
    // Nessun nome (risultato vuoto, in tenue) o troppi (in giallo), col testo cercato.
    const rispostaFornitore = async cercato => {
      await tornaAllaRicerca(A.pagina);
      await A.pagina.selectOption('#sf-stato', '');
      await A.pagina.fill('#sf-fornitore', cercato);
      await A.pagina.click('#sf-cerca');
      await aiuto.attendi(A.pagina, () => /fornitor/i.test((document.querySelector('#sf-esito') || {}).innerText || ''), `risposta per «${cercato}»`, 20000);
      return A.pagina.$eval('#sf-esito', e => ({ testo: e.innerText, giallo: Boolean(e.querySelector('.avviso-attenzione')), tenue: Boolean(e.querySelector('p.tenue:not(.avviso)')) }));
    };
    const nessuno = await rispostaFornitore('zzzz');
    registro.controlla('«zzzz»: «Nessun fornitore con «zzzz».» in tenue, come un risultato vuoto, senza motivo tecnico', nessuno.testo.trim() === 'Nessun fornitore con «zzzz».' && nessuno.tenue && !nessuno.giallo, JSON.stringify(nessuno));
    const troppi = await rispostaFornitore('prova');
    registro.controlla('«prova»: «Troppi fornitori con «prova»: scrivi qualche lettera in più.», in giallo', troppi.testo.startsWith('Troppi fornitori con «prova»: scrivi qualche lettera in più.') && troppi.giallo, JSON.stringify(troppi));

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
    await aiuto.attendi(A.pagina, () => /ora del telefono/.test((document.querySelector('#sf-esito') || {}).innerText || ''), 'frase dell\'ora', 20000);
    // C19 (09/12/2026): la frase del Designer a video, il caso tecnico nel title.
    const ora = await A.pagina.evaluate(() => {
      const e = document.querySelector('#sf-esito');
      const t = e && e.querySelector('[data-tecnico]');
      return { testo: e ? e.innerText : '', tecnico: t ? t.getAttribute('title') : '' };
    });
    registro.controlla('orologio di A avanti di 3 minuti: la frase dell\'ora a video, il caso tecnico nel title',
      /L'ora del telefono è sbagliata: correggila nelle impostazioni del telefono e riprova\./.test(ora.testo) && !/istante_fuori_finestra|HTTP/.test(ora.testo) && /istante_fuori_finestra, HTTP 401/.test(ora.tecnico), JSON.stringify(ora));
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
    await aiuto.attendi(A.pagina, () => /Nessuna rete/.test((document.querySelector('#sf-esito') || {}).innerText || ''), 'frase senza rete', 10000);
    // Testo del Designer (C19, 09/12/2026).
    registro.controlla('telefono senza rete: esattamente «Nessuna rete: riprova quando c\'è campo.»', (await testo(A.pagina, '#sf-esito')).trim() === 'Nessuna rete: riprova quando c\'è campo.', await testo(A.pagina, '#sf-esito'));
    registro.controlla('senza rete: nessun elenco di prima sotto filtri che non sono i suoi', (await A.pagina.$$('.sf-riga')).length === 0, String((await A.pagina.$$('.sf-riga')).length));
    await A.pagina.goto(app.indirizzo + '/index.html#/home');
    await A.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await aiuto.attendi(A.pagina, () => /Nessuna rete/.test((document.querySelector('#sf-frase') || {}).innerText || ''), 'frase all\'apertura senza rete', 10000);
    registro.controlla('modulo aperto senza rete: la frase e nessun pulsante', (await testo(A.pagina, '#sf-frase')).trim() === 'Nessuna rete: riprova quando c\'è campo.' && (await A.pagina.$$('#vista button')).length === 0);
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
    await aiuto.attendi(A.pagina, () => /Nessuna rete/.test((document.querySelector('#sf-esito') || {}).innerText || ''), 'frase senza rete (schermata)', 10000);
    await misura(registro, A.pagina, '08-serve-la-connessione');
    await A.contesto.setOffline(false);
    await flow.sospendi();
    await A.pagina.evaluate(() => { document.querySelector('#sf-esito').innerHTML = ''; });
    await A.pagina.click('#sf-cerca');
    await aiuto.attendi(A.pagina, () => ((document.querySelector('#sf-esito') || {}).innerText || '').trim() !== '', 'frase col server spento', 30000);
    // Dalla 0.58.0 (seguito della 0.57.0): con la rete accesa e il server
    // spento non manca la connessione, manca il server. Fino alla 0.57.0 qui si
    // controllava «Serve la connessione.», cioè il difetto.
    // C19: la frase del Designer, il caso tecnico nel title.
    registro.controlla('server spento, rete accesa: «Il servizio non si raggiunge», non «Nessuna rete»',
      (await testo(A.pagina, '#sf-esito')).trim() === 'Il servizio non si raggiunge. Riprova tra poco.', await testo(A.pagina, '#sf-esito'));
    await flow.riprendi();

    // --- §6.8 campo mancante ---------------------------------------------------------------
    registro.titolo('§6.8 Un campo che manca nella lista: errore chiaro, non un elenco vuoto');
    finta.stato.colonne.delete('Totale');
    await A.pagina.click('#sf-cerca');
    await aiuto.attendi(A.pagina, () => /è cambiato/.test((document.querySelector('#sf-esito') || {}).innerText || ''), 'frase del campo mancante', 20000);
    // C19: la frase del Designer a video, il caso e lo stato nel title.
    const campoMancante = await A.pagina.evaluate(() => {
      const e = document.querySelector('#sf-esito');
      const t = e && (e.matches('[data-tecnico]') ? e : e.querySelector('[data-tecnico]'));
      return { testo: e ? e.innerText.trim() : '', tecnico: t ? t.getAttribute('title') : '' };
    });
    registro.controlla('a video: «L\'elenco delle fatture è cambiato e non si legge più: avvisa Francesco.»; nel title lista_campi_mancanti, HTTP 502',
      campoMancante.testo === 'L\'elenco delle fatture è cambiato e non si legge più: avvisa Francesco.' && /lista_campi_mancanti, HTTP 502/.test(campoMancante.tecnico), JSON.stringify(campoMancante));
    registro.controlla('nel registro: «campi mancanti nella lista StatoFatture: Totale»', registroFunzioni.includes('lista: campi mancanti nella lista StatoFatture: Totale'), registroFunzioni.join(' | '));
    finta.stato.colonne.add('Totale');

    // --- Interruttore: conferma, con e senza dispositivi senza registrazione -------------------
    // La frase del caso vuoto è quella decisa da Francesco il 07/12/2026 (non
    // più «Nessuno resta fuori»: Bolle e Foto non si contano fino alla 0.58.0).
    // Qui c'è già chi manda senza registrazione; il caso vuoto si ottiene
    // togliendo l'elenco dalla risposta vera di `elenco`. «Annulla» lascia spento.
    registro.titolo('Interruttore: «Acceso» chiede conferma con la frase vera; «Annulla» lascia spento');
    const leggiConferma = async () => {
      await F.pagina.goto(app.indirizzo + '/index.html#/home');
      await F.pagina.goto(app.indirizzo + '/index.html#/gestione');
      // Dalla 0.63.1 il router scrive nella voce della storia quante pagine ci
      // sono sotto (core/router.js): si ricarica dopo che l'ha scritto, come
      // succede a mano. Ricaricando nello stesso istante del cambio di #,
      // Chromium può ricaricare la voce di prima (la Home).
      await F.pagina.waitForFunction(() => location.hash === '#/gestione' && history.state && Number.isInteger(history.state.n), null, { timeout: 10000 });
      await F.pagina.reload();
      await F.pagina.waitForSelector('[data-solo="acceso"]', { timeout: 20000 });
      await F.pagina.click('[data-solo="acceso"]');
      await F.pagina.waitForSelector('#g-conferma', { timeout: 10000 });
      const c = await F.pagina.evaluate(() => ({
        testo: document.querySelector('#g-conferma').innerText,
        pulsante: (document.querySelector('#g-accendi') || {}).textContent || '',
        distruttivo: document.querySelector('#g-accendi').classList.contains('btn-distruttivo'),
      }));
      await F.pagina.click('#g-annulla');
      await aiuto.attendi(F.pagina, () => !document.querySelector('#g-conferma'), 'conferma chiusa', 10000);
      c.spento = await F.pagina.$eval('[data-solo="spento"]', b => b.getAttribute('aria-checked'));
      return c;
    };
    const conUno = await leggiConferma();
    registro.controlla('uno senza registrazione: «Se accendi, <nome> vedrà nell’app solo la pagina di registrazione…» (rilievo 71), «Accendi lo stesso»; Annulla lascia spento',
      /^Se accendi, [^,]+ vedrà nell'app solo la pagina di registrazione, finché non registra il suo dispositivo\./.test(conUno.testo) && conUno.pulsante === 'Accendi lo stesso' && conUno.distruttivo && conUno.spento === 'true', JSON.stringify(conUno));
    const inviiCosa = await testo(F.pagina, '#g-invii-cosa');
    registro.controlla('sotto «Ancora senza registrazione» si dice che cosa conta «Invii» (prova, rilievo 72)', /^«Invii» conta le bolle, le foto e le operazioni sulle segnalazioni/.test(inviiCosa), inviiCosa);
    const soloAccesso = u => new URL(u).pathname.endsWith('/accesso');
    await F.pagina.route(soloAccesso, async r => {
      const risposta = await r.fetch();
      let corpo = await risposta.text();
      try {
        const j = JSON.parse(corpo);
        if (Array.isArray(j.senzaRegistrazione)) j.senzaRegistrazione = [];
        corpo = JSON.stringify(j);
      } catch { /* non JSON: com'è */ }
      await r.fulfill({ response: risposta, body: corpo });
    });
    const conNessuno = await leggiConferma();
    await F.pagina.unroute(soloAccesso);
    // Dalla 0.58.0 Bolle e Foto si contano anche loro: la frase vale per tutti i
    // moduli, e la seconda frase della 0.57.0 non deve più comparire.
    registro.controlla('nessuno senza registrazione: «Nessuno usa l\'app senza registrazione.» (senza la frase della 0.57.0) e «Accendi»; Annulla lascia spento',
      conNessuno.testo.includes('Nessuno usa l\'app senza registrazione.') && !/segnalazioni senza registrazione|si contano dalla 0\.58\.0/.test(conNessuno.testo) && !/resta fuori/.test(conNessuno.testo) && conNessuno.pulsante === 'Accendi' && !conNessuno.distruttivo && conNessuno.spento === 'true', JSON.stringify(conNessuno));
    // Chi non si conta lo dice la conferma, in una riga, con qualcuno fuori o con
    // nessuno; sotto la tabella non resta niente (Designer, 07/12/2026).
    const nonContati = 'Non si contano i telefoni con l\'app prima della 0.58.0 o senza Segnalazioni.';
    const fuoriDallaConferma = await F.pagina.$$eval('#g-non-contati', l => l.filter(e => !e.closest('#g-conferma')).length);
    registro.controlla('la riga di chi non si conta sta nella conferma, con uno fuori e con nessuno, e non sotto la tabella',
      conUno.testo.includes(nonContati) && conNessuno.testo.includes(nonContati) && fuoriDallaConferma === 0, `${conUno.testo} | ${conNessuno.testo} | fuori: ${fuoriDallaConferma}`);

    // --- §6.3 G non amministratore -------------------------------------------------------------
    registro.titolo('§6.3 Un dispositivo che legge ma non amministra non abilita, non revoca, non elenca');
    const G = conErrori(await apri(browser, app, flow, { autore: 'Giovanni Lippolis' }));
    await aiuto.attendiInstallazione(G.pagina);
    await G.pagina.goto(app.indirizzo + '/index.html#/registrazione');
    await G.pagina.waitForSelector('#reg-chiedi');
    await G.pagina.fill('#reg-nome', 'Telefono di prova G');
    await G.pagina.click('#reg-chiedi');
    await G.pagina.waitForSelector('#reg-qr svg', { timeout: 20000 });
    const [, impG, codiceG] = (await G.pagina.$eval('#reg-qr', e => e.dataset.contenuto)).split(':');
    // F abilita G scrivendo il codice letto sul suo schermo (senza inquadrare).
    // La pagina di F va riaperta: la richiesta di G non c'era.
    registro.controlla('F: la richiesta di G non c\'è finché la pagina non si rilegge', !(await F.pagina.$(`[data-abilita="${impG}"]`)));
    await F.pagina.goto(app.indirizzo + '/index.html#/home');
    await F.pagina.goto(app.indirizzo + '/index.html#/gestione');
    await F.pagina.waitForSelector(`[data-abilita="${impG}"]`, { timeout: 20000 });
    const campoG = `[data-codice-di="${impG}"]`;
    const esitoG = `[data-richiesta="${impG}"] .g-esito-riga`;
    await F.pagina.selectOption(`[data-persona-di="${impG}"]`, 'giovanni-lippolis');
    // Senza codice: la frase, nessuna richiesta, G resta in attesa.
    const abilitaPrimaG = chiamateAccesso.filter(a => a === 'abilita').length;
    await F.pagina.click(`[data-abilita="${impG}"]`);
    await F.pagina.waitForTimeout(300);
    registro.controlla('«Abilita» senza codice: «Codice sbagliato: rileggilo sul suo schermo.», G in attesa', /Codice sbagliato: rileggilo sul suo schermo\./.test(await testo(F.pagina, esitoG)) && telefoni.righe.has(`in-attesa|${impG}`), await testo(F.pagina, esitoG));
    registro.controlla('senza codice: nessun «abilita» al server', chiamateAccesso.filter(a => a === 'abilita').length === abilitaPrimaG);
    // Codice sbagliato: il server rifiuta, con la stessa frase.
    await F.pagina.fill(campoG, codiceG === 'AAAAAA' ? 'CCCCCC' : 'AAAAAA');
    await F.pagina.click(`[data-abilita="${impG}"]`);
    await aiuto.attendi(F.pagina, s => /Codice sbagliato/.test((document.querySelector(s) || {}).innerText || ''), 'codice sbagliato rifiutato', 20000, esitoG);
    registro.controlla('codice sbagliato: rifiutato dal server, «Codice sbagliato…», G in attesa', chiamateAccesso.filter(a => a === 'abilita').length === abilitaPrimaG + 1 && telefoni.righe.has(`in-attesa|${impG}`), await testo(F.pagina, esitoG));
    // Il codice letto sullo schermo di G, in minuscolo: si accetta.
    await F.pagina.fill(campoG, codiceG.toLowerCase());
    await F.pagina.click(`[data-abilita="${impG}"]`);
    await aiuto.attendi(F.pagina, i => !document.querySelector(`[data-richiesta="${i}"]`), 'G abilitato', 20000, impG);
    registro.controlla('codice in minuscolo: G abilitato come Giovanni Lippolis', telefoni.righe.has(`abilitati|${impG}`));
    await misura(registro, F.pagina, '10-gestione', { ambito: null });
    // Il campo del codice con lo stile dei campi (dalla 0.51.0, `app-bordo-campo`).
    await G.pagina.evaluate(async () => (await import('./core/accesso.js')).ricontrollaAccesso({ forza: true }));
    const tentativiG = await G.pagina.evaluate(async ({ impA: a, codice }) => {
      const s = await import('./modules/stato-fatture/servizio.js');
      const acc = await import('./core/accesso.js');
      const prova = async (azione, parametri) => { try { await s.chiama(azione, parametri); return 'accettata'; } catch (e) { return `${e.caso} ${e.stato}`; } };
      const provaAcc = async (azione, parametri) => { try { await acc.chiamaAccesso(azione, parametri); return 'accettata'; } catch (e) { return `${e.caso} ${e.stato}`; } };
      return {
        abilita: await prova('abilita', { telefono: a, codice }),
        revoca: await prova('revoca', { telefono: a }),
        elenco: await prova('elenco-telefoni', {}),
        elencoAccesso: await provaAcc('elenco'),
        revocaAccesso: await provaAcc('revoca', { dispositivo: a }),
      };
    }, { impA, codice: codiceA });
    registro.controlla('G: abilita, revoca ed elenco (Stato fatture e accesso) → non_amministratore 403', Object.values(tentativiG).every(v => v === 'non_amministratore 403'), JSON.stringify(tentativiG));
    registro.controlla('A è ancora abilitato dopo i tentativi di G', telefoni.righe.has(`abilitati|${impA}`));
    await G.pagina.goto(app.indirizzo + '/index.html#/impostazioni');
    await G.pagina.waitForSelector('#questo-dispositivo');
    await G.pagina.waitForTimeout(300);
    registro.controlla('impostazioni di G: nessun riquadro «Gestione»', !(await G.pagina.$('#riquadro-gestione')));
    await G.pagina.goto(app.indirizzo + '/index.html#/gestione');
    await G.pagina.waitForTimeout(300);
    registro.controlla('G apre #/gestione: «Solo chi amministra…», nessun elenco', /Solo chi amministra/.test(await testo(G.pagina, '#vista')) && !(await G.pagina.$('#gestione')));

    // --- S dal PC ---------------------------------------------------------------------------------
    registro.titolo('Segreteria dal browser del PC: niente benvenuto, registrata come «Alessia (Segreteria)»');
    const S = conErrori(await apri(browser, app, flow, { opzioni: { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false } }));
    await aiuto.attendiInstallazione(S.pagina);
    await S.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await S.pagina.waitForSelector('#reg-chiedi');
    registro.controlla('S: il link apre la registrazione, non il benvenuto', S.pagina.url().endsWith('#/registrazione?da=stato-fatture') && !(await S.pagina.$('#modulo-benvenuto')), S.pagina.url());
    await S.pagina.fill('#reg-nome', 'PC di prova S');
    await S.pagina.click('#reg-chiedi');
    await S.pagina.waitForSelector('#reg-qr svg', { timeout: 20000 });
    const qrS = await leggiQrDalloSchermo(S.pagina);
    registro.controlla('QR sullo schermo del PC leggibile', qrS.testo === await S.pagina.$eval('#reg-qr', e => e.dataset.contenuto), `${qrS.pxModulo.toFixed(1)} px per modulo`);
    await S.pagina.screenshot({ path: path.join(CARTELLA, '11-pc-registrazione-qr.png'), fullPage: false });
    const [, impS, codiceS] = qrS.testo.split(':');
    const rigaS = telefoni.righe.get(`in-attesa|${impS}`);
    registro.controlla('nella tabella: «PC di prova S» in attesa, tipo pc', rigaS && rigaS.Nome === 'PC di prova S' && rigaS.Tipo === 'pc', JSON.stringify(rigaS && { Nome: rigaS.Nome, Tipo: rigaS.Tipo }));
    const abilitaS = await F.pagina.evaluate(async p => {
      const a = await import('./core/accesso.js');
      try { return (await a.chiamaAccesso('abilita', p)).esito; } catch (e) { return a.fraseAccesso(e); }
    }, { dispositivo: impS, codice: codiceS, persona: 'alessia-segreteria' });
    await S.pagina.click('#reg-controlla');
    await S.pagina.waitForSelector('#reg-fatto', { timeout: 20000 });
    // Dal PC i moduli stanno nella barra a sinistra, non nelle tessere.
    await S.pagina.goto(app.indirizzo + '/index.html#/home');
    await S.pagina.reload();
    await S.pagina.waitForSelector('.voce-moduli[data-modulo]', { timeout: 20000 });
    const tS = await S.pagina.$$eval('.voce-moduli[data-modulo]', v => v.map(a => a.getAttribute('href')));
    const autoreS = await S.pagina.evaluate(async () => (await import('./core/impostazioni.js')).impostazioniApp.autore);
    registro.controlla('S abilitata come Alessia (Segreteria): tessera Stato fatture, autore dalla persona', abilitaS === 'ok' && tS.includes('#/stato-fatture') && autoreS === 'Alessia (Segreteria)', `${abilitaS} · ${tS.join(' ')} · ${autoreS}`);
    // Dalla 0.57.0 nell'elenco ci sono Roberta (Contabilità) e Alessia
    // (Segreteria), persone con l'ufficio; gli uffici da soli non ci sono.
    const operatori = await S.pagina.evaluate(async () => (await import('./core/operatori.js')).OPERATORI);
    registro.controlla('nell\'elenco degli operatori dell\'app né «Segreteria» né «Contabilità» da soli', !operatori.includes('Segreteria') && !operatori.includes('Contabilità'), operatori.join(', '));

    // --- §6.2 revoca ---------------------------------------------------------------------------
    registro.titolo('§6.2 F revoca A dal gestionale: A cerca e riceve 403, la tessera sparisce');
    await F.pagina.goto(app.indirizzo + '/index.html#/home');
    await F.pagina.goto(app.indirizzo + '/index.html#/gestione');
    await F.pagina.waitForSelector('details[data-apri="maurizio-lando"] > summary', { timeout: 20000 });
    await F.pagina.click('details[data-apri="maurizio-lando"] > summary');
    const revocaA = `[data-revoca="${impA}"]`;
    await F.pagina.waitForSelector(revocaA, { timeout: 20000 });
    await F.pagina.click(revocaA);
    registro.controlla('primo tocco su «Revoca»: chiede conferma, A ancora abilitato', (await F.pagina.$eval(revocaA, b => b.textContent)) === 'Conferma la revoca' && telefoni.righe.has(`abilitati|${impA}`));
    await F.pagina.click(revocaA);
    await aiuto.attendi(F.pagina, s => !document.querySelector(s), 'revoca confermata', 20000, revocaA);
    const rigaA = telefoni.righe.get(`revocati|${impA}`);
    registro.controlla('A in `revocati` con la data, la riga non è cancellata', rigaA && rigaA.Revocato && rigaA.Nome === 'Telefono di prova A' && !telefoni.righe.has(`abilitati|${impA}`));
    // A ha ancora la ricerca aperta: si passa dalla home per riaprire il modulo.
    await A.pagina.goto(app.indirizzo + '/index.html#/home');
    await A.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
    await aiuto.attendi(A.pagina, () => location.hash.startsWith('#/registrazione'), 'A portato alla registrazione', 20000);
    registro.controlla('A riaperto: la registrazione, non la ricerca', A.pagina.url().endsWith('#/registrazione?da=stato-fatture') && !(await A.pagina.$('#sf-cerca')), A.pagina.url());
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
    // Dalla 0.57.0 le serrature della firma (forma, istante, dispositivo,
    // firma, nonce) stanno in `verifica` di identita.js, comune a tutta l'app.
    const sorgenteIdentita = fs.readFileSync(path.join(base, 'src', 'identita.js'), 'utf8');
    const corpoVerifica = (/async function verifica\([\s\S]*?\n {2}\}/.exec(sorgenteIdentita) || [''])[0];
    const esiti = [...new Set([
      ...[...sorgente.matchAll(/esito: '([a-z_]+)'/g)].map(m => m[1]),
      ...[...corpoVerifica.matchAll(/esito: '([a-z_]+)'/g)].map(m => m[1]),
      ...[...corpoCausa.matchAll(/return '([a-z_]+)'/g)].map(m => m[1]),
      // Dalla 0.58.0 gli esiti della ricerca del fornitore (nessuno, troppi, corto).
      ...[...sorgenteLista.matchAll(/erroreFornitore\('([a-z_]+)'/g)].map(m => m[1]),
      // Dalla 0.60.0 la validazione (validazione.js) e le cause della sua lista.
      ...[...fs.readFileSync(path.join(base, 'src', 'validazione.js'), 'utf8').matchAll(/esito: '([a-z_]+)'/g)].map(m => m[1]),
      ...[...((/export function causaErroreValidazioni[\s\S]*?\n\}/.exec(fs.readFileSync(path.join(base, 'src', 'lista-validazioni.js'), 'utf8')) || [''])[0]).matchAll(/'([a-z_]+)'/g)].map(m => m[1]),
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
        // C19: la frase a video, il codice nel tecnico (title e console).
        try { await s.chiama('stato'); return 'risposta'; } catch (e) { const f = s.fraseDi(e); return `${f} [${(await import('./core/tecnico.js')).tecnicoDi(f)}]`; }
      });
      await F.pagina.unroute('**/stato-fatture**');
    }
    registro.dice('senza JSON', JSON.stringify(senzaJson));
    registro.controlla('401 senza JSON: «ha rifiutato l\'indirizzo» (chiave_funzione_rifiutata)', /^Lo Stato fatture non è configurato bene: avvisa Francesco\. \[chiave_funzione_rifiutata, HTTP 401\]$/.test(senzaJson[401]), senzaJson[401]);
    registro.controlla('404 senza JSON: «non ha ancora lo Stato fatture» (funzione_assente)', /^Lo Stato fatture non è ancora attivo: avvisa Francesco\. \[funzione_assente, HTTP 404\]$/.test(senzaJson[404]), senzaJson[404]);
    const casi = [
      { azione: 'cerca', impronta: 'x'.repeat(43), istante: 1, nonce: 'n'.repeat(16), parametri: { stato: 'Chiedere a Contabilità', cantiere: 'SNZ2.1', fornitore: "L'Edile" } },
      { azione: 'chiedi', impronta: 'y'.repeat(43), istante: 1764800000000, nonce: 'm'.repeat(20), parametri: { nome: 'Contabilità', idDispositivo: 'abc-12345' } },
      { azione: 'stato', impronta: 'z'.repeat(43), istante: 2, nonce: 'o'.repeat(16) },
      { azione: 'cerca', impronta: 'x'.repeat(43), istante: 3, nonce: 'p'.repeat(16), parametri: { continua: 'Paged=TRUE&p_DataFattura=2026-12-02T12:00:00Z&p_ID=7', cantiere: 'MNG' } },
    ];
    const nellApp = await A.pagina.evaluate(async c => { const f = await import('./modules/stato-fatture/firma.js'); return c.map(f.testoDaFirmare); }, casi);
    // Dalla 0.57.0 l'app firma con la firma unica `llitalia-1`.
    const nelleFunzioni = casi.map(sfMod.testoDaFirmareUnica);
    registro.controlla(`stringa firmata uguale in app e funzioni (${casi.length} casi)`, JSON.stringify(nellApp) === JSON.stringify(nelleFunzioni), nellApp[0]);

    // --- console --------------------------------------------------------------------------------
    // Le risposte 401/403/502 provocate apposta e il server spento lasciano in
    // console la riga di rete del browser: non sono errori dell'app.
    for (const errori of tuttiGliErrori) registro.controllaConsole(errori, ['Failed to load resource', 'net::ERR']);
    for (const t of [P, F, A, G, S]) await t.contesto.close();
  },
};
