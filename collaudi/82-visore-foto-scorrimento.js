// Da una foto all'altra scorrendo, in tutti i moduli (0.66.6; Francesco,
// 15/12/2026: «passare da una foto all'altra scorrendo. Questo capita in alcuni
// moduli ma non in tutti, ad esempio non succede in Segnalazioni»).
//
// Un visore solo (core/foto-vista.js, `apriVisore`), un gesto solo
// (core/scorrimento.js): lo usano la scheda delle Segnalazioni, «Ultime foto del
// cantiere» di Foto cantiere, le foto ancora da mandare di Segnalazioni, Bolle e
// Foto cantiere, e le foto di una segnalazione ancora in coda sul telefono. Lo
// storico di Bolle ha il suo visore di pagina (con «Correggi questa bolla») ma
// lo stesso gesto: lo prova il collaudo 25.
//
// PREVISIONE, scritta prima di girarlo (numeri attesi):
//  1. Scheda con 5 foto sul server, a 390 px: «1 di 5»; freccia destra → «2 di
//     5» e la foto cambia (indirizzo diverso, larghezza vera > 0); sinistra
//     alla prima → resta «1 di 5»; 4 gesti verso sinistra → «5 di 5», un quinto
//     resta «5 di 5»; verso destra → «4 di 5». Gesto dal bordo (8 px) e con la
//     pagina ingrandita (scala 2): nessun cambio. La cronologia non cresce
//     scorrendo (history.length uguale dopo 6 spostamenti) e un «indietro» del
//     telefono (goBack) chiude il visore restando sulla scheda. A 390 px le due
//     frecce a schermo non si vedono.
//  2. A 1536 px: le due frecce si vedono, ‹ spenta alla prima e › spenta
//     all'ultima; un tocco su › passa a «2 di 5».
//  3. Una foto sola: nessun «di», nessuna freccia, il gesto non cambia nulla.
//  4. «Ultime foto del cantiere» (MAR, 6 righe di cui 1 video): si apre la prima
//     foto e il visore dice «1 di 5» (il video non c'è), si scorre fino a «5 di 5».
//  5. Bolle (2 foto da mandare): tocco sulla prima → «1 di 2»; destra → «2 di
//     2». Foto cantiere (2 foto): idem. Segnalazione nuova (2 foto): idem.
//  6. Segnalazione aperta senza rete con 2 foto: nella scheda 2 miniature «in
//     invio», il tocco apre «1 di 2» e la foto si legge (blob); destra → «2 di 2».
//  7. Un solo visore nel codice: `touchstart` compare in un solo file di core/ e
//     modules/ (core/scorrimento.js); `.segn-intera` mai più di uno nella pagina.
//  8. Nessun errore in console.
// Schermate in materiale/schermate0666.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { identitaVera, registraTelefono } = require('./persona-registrata');
const { nuovoTelefono, configura, materiale } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0666v';
const IO = 'Paolo Sanzarello';
const ORA = Date.now();

async function schermata(pagina, nome) {
  const cartella = path.join(__dirname, 'materiale', 'schermate0666');
  fs.mkdirSync(cartella, { recursive: true });
  await pagina.screenshot({ path: path.join(cartella, `${nome}.png`), fullPage: false });
}

module.exports = {
  nome: 'Visore unico: si scorre da una foto all\'altra in tutti i moduli',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni', 'src');
    const regole = await import(pathToFileURL(path.join(base, 'regole.js')).href);
    const { creaMemoria } = await import(pathToFileURL(path.join(base, 'memoria.js')).href);
    const { codificaJpeg } = await import(pathToFileURL(path.join(base, 'miniature.js')).href);
    const archivio = creaMemoria();
    const { identita, accesso } = await identitaVera(TOKEN);
    // Le foto di prima le ha messe un'altra persona (identità di prima della 0.63.0, come nel collaudo 34).
    const DI_PRIMA = (await import(pathToFileURL(path.join(base, '..', 'collaudi', 'identita-di-prima.js')).href)).identitaDiPrima();

    const immagine = (larghezza, altezza, n) => {
      const rgb = new Uint8ClampedArray(larghezza * altezza * 3);
      const colori = [[200, 40, 40], [40, 160, 60], [40, 80, 200], [220, 160, 20], [140, 40, 160], [20, 160, 170]];
      const [cr, cg, cb] = colori[n % colori.length];
      for (let y = 0; y < altezza; y++) {
        for (let x = 0; x < larghezza; x++) {
          const i = (y * larghezza + x) * 3;
          const dentro = ((x - larghezza / 2) ** 2 + (y - altezza / 2) ** 2) < (altezza / 3) ** 2;
          rgb[i] = dentro ? cr : 90 + (x * 120) / larghezza;
          rgb[i + 1] = dentro ? cg : 110 + (y * 100) / altezza;
          rgb[i + 2] = dentro ? cb : 140;
        }
      }
      return codificaJpeg({ larghezza, altezza, rgb }, 80);
    };

    let n = 0;
    const apriSegnalazione = async (titolo, foto) => {
      n += 1;
      const idSegnalazione = `seg-0666-${String(n).padStart(4, '0')}`;
      const idPasso = `ap-0666-${String(n).padStart(4, '0')}`;
      const r = await regole.riceviPasso({
        token: TOKEN, azione: 'apertura', idClient: idPasso, idSegnalazione, operatore: 'Rosario Incarbone', titolo,
        commessa: 'MNG', ambito: 'Alloggio', unita: '7B', piano: 'P7', testo: `${titolo}: vedi le foto`, passaA: IO,
        dataIntervento: '2026-12-01T10:00:00+01:00', foto: [],
      }, archivio, { token: TOKEN, identita: DI_PRIMA });
      if (r.corpo.esito !== 'ok') throw new Error(`apertura: ${JSON.stringify(r.corpo)}`);
      for (let k = 0; k < foto.length; k++) {
        const idClient = `f${String(n).padStart(3, '0')}${String(k).padStart(4, '0')}-0000-4000-8000-000000000000`;
        const e = await regole.riceviPasso({
          token: TOKEN, azione: 'foto', idClient, idSegnalazione, idPasso, operatore: 'Rosario Incarbone',
          dataIntervento: '2026-12-01T10:00:00+01:00', foto: [{ nome: idClient, contenutoBase64: foto[k].toString('base64') }],
        }, archivio, { token: TOKEN, identita: DI_PRIMA });
        if (e.corpo.esito !== 'ok') throw new Error(`foto: ${JSON.stringify(e.corpo)}`);
      }
      return { idSegnalazione };
    };
    const cinque = await apriSegnalazione('Cinque foto', Array.from({ length: 5 }, (_, k) => immagine(800, 600, k)));
    const una = await apriSegnalazione('Una foto', [immagine(800, 600, 2)]);

    // «Ultime foto del cantiere»: 6 righe MAR, la seconda è un video.
    const due = x => String(x).padStart(2, '0');
    const scattoDi = k => {
      const t = new Date(ORA - k * 3600000 - 300000);
      return `${t.getFullYear()}${due(t.getMonth() + 1)}${due(t.getDate())}${due(t.getHours())}${due(t.getMinutes())}`;
    };
    for (let k = 6; k >= 1; k--) {
      const idClient = `c${String(k).padStart(7, '0')}-0000-4000-8000-000000000000`;
      const byte = immagine(640, 480, k);
      const riga = {
        IdClient: idClient, Commessa: 'MAR', Fase: 'Murature', Piano: '', Unita: '', Prospetto: '', Scala: '', Operatore: IO,
        DataScatto: scattoDi(k), Genere: k === 2 ? 'video' : 'foto', Tipo: 'AVANZAMENTO', Created: new Date(ORA - k * 3600000).toISOString(),
        FileRef: `/sites/Prova/FotoCantiere/${idClient}.jpg`, File: { Length: String(byte.length) },
      };
      archivio.invii.foto.push(riga);
      archivio.fileFoto.set(riga.FileRef, byte);
    }

    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/accesso')) return accesso.gestisci(dati);
      if (url.startsWith('/segnalazioni-elenco')) return regole.leggi(dati, archivio, { token: TOKEN, identita });
      if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      return 200;
    };

    const { pagina: p, contesto, errori } = await nuovoTelefono(browser);
    await p.goto(app.indirizzo + '/index.html');
    await p.evaluate(([nome, segn]) => {
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: nome }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    }, [IO, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN }]);
    await registraTelefono(p, identita, IO);
    await configura(p, app.indirizzo, {
      bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
      foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 20 },
    });
    await p.evaluate(([nome, segn]) => {
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: nome }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    }, [IO, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN }]);

    // L'elenco letto dal server: la scheda trova le segnalazioni nell'ultimo elenco salvato.
    await p.goto(app.indirizzo + '/index.html#/segnalazioni');
    await aiuto.attendi(p, () => /Elenco aggiornato/.test(document.body.innerText), 'elenco letto dal server', 30000);

    // ---- gli attrezzi -------------------------------------------------------------
    const posizione = () => p.$eval('#intera-posizione', e => e.textContent.trim()).catch(() => '(assente)');
    const fotoVista = () => p.$eval('.segn-intera-foto', i => `${i.complete && i.naturalWidth > 0 ? i.naturalWidth : 0}|${i.src}`).catch(() => '0|');
    const attendiFoto = (descrizione = 'foto intera') => aiuto.attendi(p, () => {
      const i = document.querySelector('.segn-intera-foto');
      return i && i.complete && i.naturalWidth > 0;
    }, descrizione, 30000);
    // Il gesto di un dito sul visore (come nel collaudo 25).
    const gesto = async (x0, y0, x1, y1) => {
      await p.evaluate(({ x0, y0, x1, y1 }) => {
        const visore = document.querySelector('#segn-intera');
        const t = (x, y) => new Touch({ identifier: 1, target: visore, clientX: x, clientY: y });
        const a = t(x0, y0);
        const m = t((x0 + x1) / 2, (y0 + y1) / 2);
        const b = t(x1, y1);
        visore.dispatchEvent(new TouchEvent('touchstart', { touches: [a], targetTouches: [a], changedTouches: [a], bubbles: true }));
        visore.dispatchEvent(new TouchEvent('touchmove', { touches: [m], targetTouches: [m], changedTouches: [m], bubbles: true }));
        visore.dispatchEvent(new TouchEvent('touchmove', { touches: [b], targetTouches: [b], changedTouches: [b], bubbles: true }));
        visore.dispatchEvent(new TouchEvent('touchend', { touches: [], targetTouches: [], changedTouches: [b], bubbles: true }));
      }, { x0, y0, x1, y1 });
      await p.waitForTimeout(250);
    };
    const versoSinistra = () => gesto(300, 400, 120, 410);
    const versoDestra = () => gesto(90, 400, 270, 410);
    const scheda = async (s, giro) => {
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${s.idSegnalazione}&t=${giro}`);
      await p.waitForSelector('#segn-titolo-scheda');
    };
    const attendiMiniature = quante => aiuto.attendi(p, q => document.querySelectorAll('#segn-griglia .segn-mini img').length >= q
      && [...document.querySelectorAll('#segn-griglia .segn-mini img')].every(i => i.complete && i.naturalWidth > 0), `${quante} miniature`, 30000, quante);

    // ---- 1. Scheda, telefono -------------------------------------------------------
    registro.titolo('Scheda con 5 foto, a 390 px: dito, tastiera, capi, bordo, zoom, «indietro»');
    await p.setViewportSize({ width: 390, height: 844 });
    await scheda(cinque, 1);
    await attendiMiniature(5);
    await p.click('#segn-griglia button.segn-mini');
    await attendiFoto();
    registro.controlla('si apre sulla prima: «1 di 5»', (await posizione()) === '1 di 5', await posizione());
    const lunghezzaCronologia = await p.evaluate(() => history.length);
    const foto1 = await fotoVista();
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(150);
    await attendiFoto();
    const foto2 = await fotoVista();
    registro.controlla('freccia destra: «2 di 5» e la foto è un\'altra', (await posizione()) === '2 di 5' && foto1 !== foto2 && !foto2.startsWith('0|'), `${await posizione()} · ${foto1.split('|')[0]} → ${foto2.split('|')[0]}`);
    await p.keyboard.press('ArrowLeft');
    await p.waitForTimeout(150);
    await p.keyboard.press('ArrowLeft');
    await p.waitForTimeout(150);
    registro.controlla('freccia sinistra alla prima: resta «1 di 5» (non ricomincia)', (await posizione()) === '1 di 5', await posizione());
    for (let i = 0; i < 4; i += 1) await versoSinistra();
    registro.controlla('quattro gesti verso sinistra: «5 di 5»', (await posizione()) === '5 di 5', await posizione());
    await versoSinistra();
    registro.controlla('un quinto gesto: resta «5 di 5»', (await posizione()) === '5 di 5', await posizione());
    await versoDestra();
    registro.controlla('verso destra: «4 di 5»', (await posizione()) === '4 di 5', await posizione());
    await attendiFoto();
    await gesto(8, 400, 250, 405);
    registro.controlla('gesto dal bordo sinistro (8 px): non cambia', (await posizione()) === '4 di 5', await posizione());
    await gesto(200, 150, 180, 650);
    registro.controlla('gesto verticale: non cambia', (await posizione()) === '4 di 5', await posizione());
    const cdp = await contesto.newCDPSession(p);
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
    await aiuto.attendi(p, () => window.visualViewport.scale > 1.5, 'pagina ingrandita', 5000);
    await versoSinistra();
    registro.controlla('con la pagina ingrandita (zoom a due dita): il dito sposta la foto, non cambia', (await posizione()) === '4 di 5', await posizione());
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
    await aiuto.attendi(p, () => window.visualViewport.scale < 1.01, 'pagina normale', 5000);
    await versoSinistra();
    registro.controlla('di nuovo a scala 1 lo stesso gesto cambia: «5 di 5»', (await posizione()) === '5 di 5', await posizione());
    const cronologiaDopo = await p.evaluate(() => history.length);
    registro.controlla('scorrere non aggiunge passi alla cronologia', cronologiaDopo === lunghezzaCronologia, `${lunghezzaCronologia} → ${cronologiaDopo}`);
    const frecceTelefono = await p.$$eval('.segn-intera-freccia', l => l.map(e => getComputedStyle(e).display));
    registro.controlla('a 390 px le due frecce a schermo non si vedono', frecceTelefono.length === 2 && frecceTelefono.every(d => d === 'none'), frecceTelefono.join(','));
    await attendiFoto();
    await schermata(p, 'visore-390-chiaro');
    await p.goBack();
    await aiuto.attendi(p, () => !document.querySelector('.segn-intera'), 'visore chiuso dall\'indietro del telefono', 10000);
    registro.controlla('«indietro» del telefono chiude il visore e si resta sulla scheda', /#\/segnalazioni\/scheda/.test(await p.evaluate(() => location.hash)) && (await p.$('#segn-titolo-scheda')) !== null);

    // ---- 2. Scheda, PC -------------------------------------------------------------
    registro.titolo('Scheda con 5 foto, a 1536 px: due frecce a schermo');
    await p.setViewportSize({ width: 1536, height: 900 });
    await scheda(cinque, 2);
    await attendiMiniature(5);
    await p.click('#segn-griglia button.segn-mini');
    await attendiFoto();
    const frecce = await p.$$eval('.segn-intera-freccia', l => l.map(e => ({ d: getComputedStyle(e).display, spenta: e.disabled, w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) })));
    registro.controlla('le due frecce si vedono, almeno 44 × 44 px', frecce.length === 2 && frecce.every(f => f.d !== 'none' && f.w >= 44 && f.h >= 44), JSON.stringify(frecce));
    registro.controlla('alla prima «foto prima» è spenta, «foto dopo» no', frecce[0].spenta === true && frecce[1].spenta === false, JSON.stringify(frecce));
    const chiudi = await p.$eval('#intera-chiudi', e => { const r = e.getBoundingClientRect(); const pos = document.querySelector('#intera-posizione').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), destra: Math.round(innerWidth - r.right), dopoPosizione: r.left >= pos.right, tonda: getComputedStyle(e).borderRadius }; });
    registro.controlla('la ✕ è tonda, 56 × 56, in alto a destra, dopo «N di M»', chiudi.w === 56 && chiudi.h === 56 && chiudi.destra <= 16 && chiudi.dopoPosizione && chiudi.tonda === '50%', JSON.stringify(chiudi));
    await schermata(p, 'visore-1536-chiaro');
    await p.click('#intera-dopo');
    await attendiFoto();
    registro.controlla('tocco su ›: «2 di 5»', (await posizione()) === '2 di 5', await posizione());
    for (let i = 0; i < 3; i += 1) { await p.click('#intera-dopo'); await p.waitForTimeout(150); }
    const ultime = await p.$$eval('.segn-intera-freccia', l => l.map(e => e.disabled));
    registro.controlla('all\'ultima «foto dopo» è spenta e la posizione è «5 di 5»', ultime[1] === true && ultime[0] === false && (await posizione()) === '5 di 5', `${await posizione()} · ${ultime}`);
    await p.click('#intera-chiudi');
    await aiuto.attendi(p, () => !document.querySelector('.segn-intera'), 'visore chiuso', 10000);
    registro.controlla('La ✕ chiude il visore e lascia la scheda', (await p.$('#segn-titolo-scheda')) !== null);
    // Il tema scuro, a 1536.
    await p.emulateMedia({ colorScheme: 'dark' });
    await p.click('#segn-griglia button.segn-mini');
    await attendiFoto();
    await schermata(p, 'visore-1536-scuro');
    await p.click('#intera-chiudi');
    await p.emulateMedia({ colorScheme: 'light' });

    // ---- 3. Una foto sola ----------------------------------------------------------
    registro.titolo('Una foto sola: niente «di», niente frecce');
    await p.setViewportSize({ width: 390, height: 844 });
    await scheda(una, 3);
    await attendiMiniature(1);
    await p.click('#segn-griglia button.segn-mini');
    await attendiFoto();
    const solo = await p.evaluate(() => ({ pos: document.querySelector('#intera-posizione').textContent.trim(), frecce: document.querySelectorAll('.segn-intera-freccia').length }));
    registro.controlla('nessuna posizione e nessuna freccia', solo.pos === '' && solo.frecce === 0, JSON.stringify(solo));
    await versoSinistra();
    registro.controlla('il gesto non cambia niente e il visore resta aperto', (await p.$('.segn-intera-foto')) !== null);
    await p.click('#intera-chiudi');
    await aiuto.attendi(p, () => !document.querySelector('.segn-intera'), 'visore chiuso', 10000);

    // ---- 4. Ultime foto del cantiere -------------------------------------------------
    registro.titolo('«Ultime foto del cantiere»: si scorre fra le foto, il video non c\'è');
    await p.goto(`${app.indirizzo}/index.html#/foto/ultime?c=MAR`);
    await aiuto.attendi(p, () => document.querySelectorAll('.segn-foto-riga').length === 6
      && document.querySelectorAll('.segn-foto-riga .segn-mini-attesa').length === 0, '6 righe con le miniature', 60000);
    await p.click('.segn-foto-riga button.segn-mini');
    await attendiFoto();
    registro.controlla('«1 di 5»: sei righe, un video, cinque foto', (await posizione()) === '1 di 5', await posizione());
    for (let i = 0; i < 4; i += 1) await versoSinistra();
    registro.controlla('quattro gesti: «5 di 5»; un altro non cambia', (await posizione()) === '5 di 5', await posizione());
    await versoSinistra();
    registro.controlla('all\'ultima ci si ferma', (await posizione()) === '5 di 5', await posizione());
    await p.click('#intera-chiudi');
    await aiuto.attendi(p, () => !document.querySelector('.segn-intera'), 'visore chiuso', 10000);

    // ---- 5. Foto ancora da mandare: Bolle, Foto cantiere, Segnalazioni -----------------
    registro.titolo('Bolle: due foto da mandare, tocco e scorrimento');
    await p.goto(`${app.indirizzo}/index.html#/bolle`);
    await p.waitForSelector('#cantiere');
    await p.setInputFiles('#input-galleria', [materiale('bolla.jpg'), materiale('bolla2.jpg')]);
    await aiuto.attendi(p, () => document.querySelectorAll('.bolle-anteprima').length === 2, 'due anteprime', 60000);
    await p.click('.bolle-anteprima img');
    await attendiFoto();
    registro.controlla('Bolle: «1 di 2»', (await posizione()) === '1 di 2', await posizione());
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(200);
    await attendiFoto();
    registro.controlla('Bolle: freccia destra «2 di 2»', (await posizione()) === '2 di 2', await posizione());
    await p.click('#intera-chiudi');
    await aiuto.attendi(p, () => !document.querySelector('.segn-intera'), 'visore chiuso', 10000);

    registro.titolo('Foto cantiere: due foto da mandare');
    await p.goto(`${app.indirizzo}/index.html#/foto`);
    await p.waitForSelector('#input-galleria', { state: 'attached' });
    await p.setInputFiles('#input-galleria', [materiale('foto-cantiere.jpg'), materiale('foto-cantiere.jpg')]);
    await aiuto.attendi(p, () => document.querySelectorAll('.foto-anteprima').length === 2, 'due anteprime', 90000);
    await p.click('.foto-anteprima img');
    await attendiFoto();
    registro.controlla('Foto cantiere: «1 di 2»', (await posizione()) === '1 di 2', await posizione());
    await versoSinistra();
    await attendiFoto();
    registro.controlla('Foto cantiere: gesto «2 di 2»', (await posizione()) === '2 di 2', await posizione());
    await p.click('#intera-chiudi');
    await aiuto.attendi(p, () => !document.querySelector('.segn-intera'), 'visore chiuso', 10000);

    registro.titolo('Segnalazione nuova: due foto scelte, tocco e scorrimento');
    await p.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
    await p.waitForSelector('#commessa');
    await p.setInputFiles('#galleria', [materiale('foto-cantiere.jpg'), materiale('foto-cantiere.jpg')]);
    await aiuto.attendi(p, () => document.querySelectorAll('#anteprime img').length === 2, 'due anteprime', 60000);
    await p.click('#anteprime img');
    await attendiFoto();
    registro.controlla('Segnalazione nuova: «1 di 2», poi «2 di 2»', (await posizione()) === '1 di 2', await posizione());
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(200);
    registro.controlla('freccia destra: «2 di 2»', (await posizione()) === '2 di 2', await posizione());
    await p.click('#intera-chiudi');
    await aiuto.attendi(p, () => !document.querySelector('.segn-intera'), 'visore chiuso', 10000);

    // ---- 6. Foto ancora in coda sul telefono -------------------------------------------
    registro.titolo('Segnalazione aperta senza rete con 2 foto: nella scheda si vedono e si scorrono');
    await contesto.setOffline(true);
    await p.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
    await p.waitForSelector('#commessa');
    await p.selectOption('#commessa', 'MNG');
    await p.check('input[name="ambito"][value="Alloggio"]');
    await p.waitForSelector('#unita');
    await p.selectOption('#unita', { index: 1 });
    await p.fill('#titolo', 'Foto senza rete');
    await p.fill('#testo', 'Due foto, nessuna rete');
    await p.setInputFiles('#galleria', [materiale('foto-cantiere.jpg'), materiale('foto-cantiere.jpg')]);
    await aiuto.attendi(p, () => document.querySelectorAll('#anteprime img').length === 2, 'due anteprime', 60000);
    await p.click('#invia-segnalazione');
    await p.waitForSelector('#segn-coda');
    const idLocale = await p.evaluate(() => new Promise(fatto => {
      const r = indexedDB.open('llitalia-segnalazioni');
      r.onsuccess = () => {
        const q = r.result.transaction('passi', 'readonly').objectStore('passi').getAll();
        q.onsuccess = () => fatto((q.result.find(x => x.azione === 'apertura' && x.titolo === 'Foto senza rete') || {}).idSegnalazione || '');
      };
    }));
    await scheda({ idSegnalazione: idLocale }, 4);
    await p.waitForSelector('#segn-foto-locali button.segn-mini');
    const locali = await p.$$eval('#segn-foto-locali button.segn-mini img', l => l.length);
    registro.controlla('2 miniature «in invio» nella scheda', locali === 2, String(locali));
    const fraseLocali = await p.$eval('#segn-foto-locali', e => e.textContent.replace(/\s+/g, ' ').trim());
    registro.controlla('la frase sopra le miniature: «…in invio: toccane una per vederla.»', /2 foto sono ancora sul telefono, in invio: toccane una per vederla\./.test(fraseLocali), fraseLocali);
    await schermata(p, 'scheda-foto-in-coda-390');
    await p.click('#segn-foto-locali button.segn-mini');
    await attendiFoto('foto in coda aperta');
    registro.controlla('la foto ancora sul telefono si apre: «1 di 2»', (await posizione()) === '1 di 2', await posizione());
    await versoSinistra();
    await attendiFoto();
    registro.controlla('e si scorre: «2 di 2»', (await posizione()) === '2 di 2', await posizione());
    await p.click('#intera-chiudi');
    await aiuto.attendi(p, () => !document.querySelector('.segn-intera'), 'visore chiuso', 10000);
    await contesto.setOffline(false);

    // ---- 7. Un visore solo nel codice ---------------------------------------------------
    registro.titolo('Un visore solo, un gesto solo');
    const radice = path.join(__dirname, '..');
    const conTouch = [];
    const cerca = cartella => {
      for (const voce of fs.readdirSync(cartella, { withFileTypes: true })) {
        const pieno = path.join(cartella, voce.name);
        if (voce.isDirectory()) { if (voce.name !== 'vendor') cerca(pieno); } else if (/\.js$/.test(voce.name) && /touchstart/.test(fs.readFileSync(pieno, 'utf8').replace(/\/\/.*$/gm, ''))) conTouch.push(path.relative(radice, pieno).replace(/\\/g, '/'));
      }
    };
    cerca(path.join(radice, 'core'));
    cerca(path.join(radice, 'modules'));
    registro.controlla('`touchstart` compare solo in core/scorrimento.js', conTouch.length === 1 && conTouch[0] === 'core/scorrimento.js', conTouch.join(', '));

    const veri = errori.filter(e => !/Failed to load resource|net::/.test(e));
    registro.controlla('nessun errore in console', veri.length === 0, veri.join(' | '));
    await contesto.close();
  },
};
