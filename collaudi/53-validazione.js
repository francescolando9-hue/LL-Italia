// Collaudo 53 — La validazione delle fatture (dalla 0.60.0, specifica del
// pannello di validazione §3, fase 1; grafica del Designer del 08/12/2026 15:45,
// decisioni di Francesco del 08/12 15:29 e 15:31).
//
// Le funzioni vere (funzioni/src/stato-fatture.js, validazione.js,
// copia-fattura.js, accesso.js, identita.js) su tabelle in memoria, la lista
// dello Stato fatture finta (6.000 righe inventate), la lista delle validazioni
// finta e le copie in PDF finte (un PDF inventato di una pagina); i dispositivi
// sono browser veri con le chiavi di WebCrypto. Persone inventate:
// «Amministratore di prova» (amministra), «Validatore Gamma», «Validatore Delta».
//
// PREVISIONE, scritta prima di girarlo:
//  1  G (valida soltanto) ha la voce «Stato fatture» nella barra; il modulo
//     apre le due colonne «Da verificare», senza schede né ricerca; «Da fare 0»,
//     «Nessuna fattura da verificare.», a destra «Scegli una fattura
//     dall'elenco.»; `cerca` dal suo browser → non_abilitato;
//  2  F ha «Cerca le fatture | Girate»; cerca un fornitore, ogni riga ha
//     «Apri la scheda»; la scheda apre la forma B (dalla 0.62.0, V8): nella
//     barra i risultati della ricerca col filtro in breve e il numero, senza
//     «Da fare | Tutte», «1 di N», niente «‹ Torna ai risultati» da PC;
//     scheda e PDF (cornice con un indirizzo blob:); «Gira a…» apre il pannello
//     da destra; gira a G con una nota → il pannello si chiude, «Girata a
//     Validatore Gamma.», «Girata a» elenca G con «Da fare»; riaperto, G ha
//     « · già girata» e sceglierla dà «Già girata a Validatore Gamma il
//     GG/MM/AAAA.» con «Gira la fattura» spento; Esc chiude; gira a G anche una
//     seconda fattura; nell'indirizzo mai la chiave;
//  3  G: «Da fare 2»; apre la prima → «1 di 2 da fare», «‹ Precedente» spento,
//     «Successiva ›» acceso; nella testa «Girata da …» e la nota di F; le
//     precedenti (1–20) con «N fatture · ultimi due anni e le aperte»; niente
//     «Gira a…»; il PDF accanto; «Valida» senza scelta → «Scegli Va bene, Da
//     rivedere o Non va bene.» sotto le scelte; nota di 512 caratteri → «512 /
//     500» e «La nota è troppo lunga…» sotto la nota; «Da rivedere» + nota →
//     «Validazione salvata.», «Valida di nuovo», la riga in elenco dice «Da
//     rivedere» e resta con «Da fare»; poi «Va bene» → «Validazioni 2», la
//     prima voce «Ultima» con «Va bene»; 3 righe nella lista, nessuna cancellata;
//  4  D: «Da fare 0»; `scheda` e `copia` di quella fattura dal suo browser →
//     non_girata;
//  5  F «Girate», «Tutte»: «Validatore Gamma:» e «Va bene»; a 1920 tre colonne
//     (elenco, scheda, PDF; niente striscia); a 2560 lo stesso;
//  6  i casi del PDF: troppo pesante per F → la frase e «Apri in una pagina
//     nuova»; non PDF per G → «…: avvisa Francesco.» senza comando;
//  7  al telefono (390 e 360) G: elenco, scheda in colonna, scelte una sotto
//     l'altra, «Valida» a tutta larghezza, «Apri la fattura»; F al telefono:
//     «Le fatture si girano dal PC.»;
//  8  niente copie: 0 dati di fatture in localStorage e IndexedDB, 0 risposte
//     della funzione nelle cache; nessuna chiave di fattura negli indirizzi;
//  9  gestionale: l'interruttore «Validazione fatture», acceso per G;
// 10  ogni schermata con le misure del 44 (contrasti, testi ≥ 14 px, zone ≥ 56
//     px, 8 px fra due tocchi, niente scorrimento orizzontale), nei due temi;
//     0 errori in console oltre ai rifiuti voluti (403, 413, 502).
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');
const { SCANSIONE_TESTI, SCANSIONE_ZONE, SCANSIONE_DISTANZE } = require('./scansioni');

const TOKEN = 'LLI-SEGN-collaudo-0600';
const CARTELLA = path.join(__dirname, 'materiale', 'schermate0600');
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'validazione-fatture'], ruoli: ['amministra'] },
  { nome: 'Validatore Gamma', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto', 'segnalazioni', 'validazione-fatture'], ruoli: ['firma'] },
  { nome: 'Validatore Delta', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto', 'segnalazioni', 'validazione-fatture'], ruoli: ['firma'] },
];

// Un PDF inventato di una pagina: «Fattura di prova».
const PDF_FINTO = Buffer.from([
  '%PDF-1.4',
  '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
  '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
  '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj',
  '4 0 obj<</Length 52>>stream',
  'BT /F1 28 Tf 72 760 Td (Fattura di prova) Tj ET',
  'endstream endobj',
  '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj',
  'trailer<</Root 1 0 R>>',
  '%%EOF',
].join('\n'));

module.exports = {
  nome: 'Validazione delle fatture: due colonne, fattura accanto, giro, validazione firmata, filtro sul server',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const sfMod = await imp('src/stato-fatture.js');
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListaStatoFatture } = await imp('src/lista-stato-fatture.js');
    const { creaListaValidazioni } = await imp('src/lista-validazioni.js');
    const { creaLettoreCopie } = await imp('src/copia-fattura.js');
    const { creaListaFinta } = await imp('collaudi/lista-finta.js');
    const { creaListaValidazioniFinta } = await imp('collaudi/lista-validazioni-finta.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();

    const sito = 'https://esempio.sharepoint.invalid/sites/prova';
    const finta = creaListaFinta();
    finta.stato.descrizione = 'Estratto di prova; lista aggiornata il 08/12/2026 21:00.';
    // Le copie nella raccolta del sito, come le vere (06/12/2026).
    for (const r of finta.righe) if (r.Fattura) r.Fattura = r.Fattura.replace('http://server-di-prova.invalid/fatture/', `${sito}/CopieLeggibiliFatture/`);
    const vfinta = creaListaValidazioniFinta();
    // Le copie: un PDF inventato; `guasto` simula i casi del server.
    const copieFinte = { letti: 0, guasto: null };
    const copie = creaLettoreCopie({
      sito,
      chiama: async () => {
        copieFinte.letti += 1;
        if (copieFinte.guasto === 'grande') throw Object.assign(new Error('copia di 9999999 byte'), { troppoGrande: true });
        if (copieFinte.guasto === 'nonpdf') return { byte: new Uint8Array(Buffer.from('<html>non un PDF</html>')) };
        return { byte: new Uint8Array(PDF_FINTO) };
      },
    });
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const registroFunzioni = [];
    const sf = sfMod.creaStatoFatture({
      identita, lista: creaListaStatoFatture({ sito, chiama: finta.chiama }), validazioni: creaListaValidazioni({ sito, chiama: vfinta.chiama }), copie, token: TOKEN,
      registra: (passo, e) => registroFunzioni.push(`${passo}: ${e && e.message}`),
    });
    const acc = creaAccesso({ identita, token: TOKEN });
    // Il PDF va in binario, come fa src/index.js.
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/stato-fatture')) {
        const esito = await sf.gestisci(dati);
        if (esito.binario) return { stato: esito.stato, binario: Buffer.from(esito.binario), tipo: esito.tipo };
        return esito;
      }
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    // Un dispositivo registrato a una persona: la richiesta parte dal browser
    // (la chiave nasce lì), l'abilitazione la fa il collaudo sulla tabella.
    async function dispositivo(nome, persona, { opzioni = PC, amministra = false } = {}) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      t.indirizzi = [];
      t.pagina.on('framenavigated', f => { if (f === t.pagina.mainFrame()) t.indirizzi.push(f.url()); });
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s)), segn);
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di prova ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(persona) });
      if (amministra) identita.scorta.add(impronta);
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(200);
    };
    // L'elenco ha finito di caricare quando il filtro ha il numero.
    const elencoPronto = async t => {
      await t.pagina.waitForFunction(() => /Da fare \d+/.test((document.querySelector('[data-solo="da-fare"]') || {}).innerText || ''), null, { timeout: 20000 });
      await t.pagina.waitForTimeout(150);
    };
    const pdfPronto = t => t.pagina.waitForFunction(() => /^blob:/.test((document.querySelector('#sf-pdf') || {}).src || ''), null, { timeout: 20000 });
    const chiamaDa = (t, azione, parametri) => t.pagina.evaluate(async ([a, p]) => {
      const s = await import('./modules/stato-fatture/servizio.js');
      try {
        await s.chiama(a, p, { binario: a === 'copia' });
        return 'ok';
      } catch (e) {
        return e.caso;
      }
    }, [azione, parametri]);
    // Da PC la home non ha tessere: i moduli sono le voci della barra a sinistra (collaudo 46).
    const voci = async t => {
      await vai(t, '#/home', '.home-pc');
      await t.pagina.waitForSelector('.voce-moduli', { timeout: 20000 });
      return t.pagina.$$eval('.voce-moduli', x => x.map(a => a.getAttribute('href')));
    };
    // Le misure del 44 e la schermata, nei due temi, alla misura data.
    async function guarda(t, nome, larghezza, altezza) {
      const prima = t.pagina.viewportSize();
      if (!prima || prima.width !== larghezza || prima.height !== altezza) {
        await t.pagina.setViewportSize({ width: larghezza, height: altezza });
        await t.pagina.waitForTimeout(250);
      }
      for (const tema of ['chiaro', 'scuro']) {
        await t.pagina.evaluate(x => window.temaApp.imposta(x), tema);
        await t.pagina.waitForTimeout(200);
        const tx = await t.pagina.evaluate(SCANSIONE_TESTI);
        const zn = await t.pagina.evaluate(SCANSIONE_ZONE);
        const di = await t.pagina.evaluate(SCANSIONE_DISTANZE);
        const largo = await t.pagina.evaluate(l => Math.max(document.documentElement.scrollWidth, window.innerWidth) - l, larghezza);
        const dove = `${nome} a ${larghezza}, tema ${tema}`;
        registro.controlla(`${dove}: ogni testo (${tx.misurati}) ≥ 4,5:1 (3:1 se grande)`, tx.misurati > 0 && tx.guasti.length === 0, tx.guasti.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.rapporto}`).join(' | '));
        registro.controlla(`${dove}: nessun testo sotto i 14 px`, tx.piccoli.length === 0, tx.piccoli.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.px}`).join(' | '));
        registro.controlla(`${dove}: ogni comando (${zn.contati}) ha la zona da toccare ≥ 56 px`, zn.contati > 0 && zn.piccoli.length === 0, zn.piccoli.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.w}×${g.h}`).join(' | '));
        registro.controlla(`${dove}: due cose da toccare vicine stanno a ≥ 8 px (${di.coppie} coppie)`, di.strette.length === 0, di.strette.slice(0, 5).map(s => `${s.a} e ${s.b} a ${s.px} px`).join(' | '));
        registro.controlla(`${dove}: nessuno scorrimento orizzontale`, largo <= 0, `${largo} px in più`);
        const cartella = path.join(CARTELLA, `${larghezza}x${altezza}`);
        fs.mkdirSync(cartella, { recursive: true });
        await t.pagina.screenshot({ path: path.join(cartella, `${nome}-${tema}.png`) });
      }
      await t.pagina.evaluate(() => window.temaApp.imposta('chiaro'));
    }

    const F = await dispositivo('F', 'Amministratore di prova', { amministra: true });
    const G = await dispositivo('G', 'Validatore Gamma');
    const D = await dispositivo('D', 'Validatore Delta');

    // --- 1 G valida soltanto ---------------------------------------------------------
    registro.titolo('1 Chi valida soltanto: la pagina «Da verificare», niente ricerca');
    const vG = await voci(G);
    registro.controlla('G ha la voce «Stato fatture» nella barra', vG.includes('#/stato-fatture'), vG.join(' '));
    await vai(G, '#/stato-fatture', '#sf-da-validare');
    await elencoPronto(G);
    // Dalla 0.62.0 (V7): senza fattura aperta l'elenco è la pagina, e la barra
    // non ha l'elenco.
    registro.controlla('G: l\'elenco è la pagina, senza colonne, schede né ricerca', !(await G.pagina.$('.sf-v-colonne')) && Boolean(await G.pagina.$('.sf-v-lista-pc')) && !(await G.pagina.$('.sf-schede')) && !(await G.pagina.$('#sf-cerca')), await testo(G.pagina, '#vista'));
    registro.controlla('G: «Da fare 0», «Nessuna fattura da verificare.»', /Da fare 0/.test(await testo(G.pagina, '[data-solo="da-fare"]')) && (await testo(G.pagina, '#sf-vuoto')).trim() === 'Nessuna fattura da verificare.', await testo(G.pagina, '#sf-elenco'));
    registro.controlla('senza fattura aperta la barra non ha l\'elenco', await G.pagina.$eval('#barra-pezzo', e => e.hidden && e.childElementCount === 0));
    registro.controlla('G: `cerca` dal suo browser → non_abilitato', (await chiamaDa(G, 'cerca', { fornitore: 'Fornitore' })) === 'non_abilitato');
    await guarda(G, '01-da-validare-vuoto', 1536, 864);

    // --- 2 F gira ------------------------------------------------------------------------
    registro.titolo('2 Francesco: «Cerca le fatture | Girate», forma A, «Gira a…» da destra');
    await vai(F, '#/stato-fatture', '#sf-fornitore');
    registro.controlla('F: «Cerca le fatture» e «Girate»', /Cerca le fatture\s*Girate/.test(await testo(F.pagina, '.sf-schede')), await testo(F.pagina, '.sf-schede'));
    const k1 = finta.righe[3000];
    await F.pagina.fill('#sf-fornitore', k1.Title);
    await F.pagina.click('#sf-cerca');
    await F.pagina.waitForSelector('#sf-elenco .sf-apri-scheda', { timeout: 20000 });
    const righeF = await F.pagina.$$eval('#sf-elenco tr', x => x.length);
    const schedeF = await F.pagina.$$eval('#sf-elenco .sf-apri-scheda', x => x.length);
    const testoScheda = (await testo(F.pagina, '#sf-elenco .sf-apri-scheda')).trim();
    registro.controlla(`F: ogni riga (${righeF}) ha «Apri la scheda»`, righeF > 0 && schedeF === righeF && testoScheda === 'Apri la scheda', `${schedeF}/${righeF} «${testoScheda}»`);
    await guarda(F, '02-cerca-con-scheda', 1536, 864);
    await F.pagina.click('#sf-elenco .sf-apri-scheda');
    await F.pagina.waitForSelector('#sf-gira-apri', { timeout: 20000 });
    await pdfPronto(F);
    // Dalla 0.62.0 (forma B, V8): niente striscia; nella barra i risultati della
    // ricerca, col filtro in breve e il numero, la fattura aperta segnata.
    const barraF = await F.pagina.evaluate(() => ({
      striscia: Boolean(document.querySelector('#sf-striscia')),
      titolo: (document.querySelector('#barra-pezzo .sf-b-titolo') || {}).innerText || '',
      righe: document.querySelectorAll('#barra-pezzo .sf-b-riga').length,
      filtro: Boolean(document.querySelector('#barra-pezzo [data-solo]')),
      aperta: document.querySelectorAll('#barra-pezzo .sf-b-riga[aria-current="true"]').length,
    }));
    registro.controlla(`forma B: nella barra «${barraF.titolo.replace(/\s+/g, ' ')}», ${barraF.righe} righe, senza «Da fare | Tutte»; scheda e PDF accanto`,
      Boolean(await F.pagina.$('.sf-v-aperta')) && !barraF.striscia && barraF.titolo.replace(/\s+/g, ' ').trim() === `Tutti gli stati · tutti i cantieri · «${k1.Title}» · ${righeF}` && barraF.righe === righeF && !barraF.filtro && barraF.aperta === 1, JSON.stringify(barraF));
    registro.controlla(`Precedente e Successiva sui risultati: «1 di ${righeF}»`, (await testo(F.pagina, '#sf-posizione')).trim() === `1 di ${righeF}`, await testo(F.pagina, '#sf-posizione'));
    registro.controlla('da PC niente «‹ Torna ai risultati» (deciso alle 23:38)', !(await F.pagina.$('#sf-torna')));
    const larghezze = await F.pagina.evaluate(() => ['#sf-destra', '#sf-fattura-colonna'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().width)));
    registro.controlla(`scheda ≈ 560 px e fattura il resto (${larghezze.join(' e ')})`, Math.abs(larghezze[0] - 560) <= 2 && larghezze[1] > 300, larghezze.join(','));
    const chiaveScheda = (await testo(F.pagina, '#sf-scheda-fornitore')).trim();
    registro.controlla('la scheda è del fornitore cercato', chiaveScheda === k1.Title, chiaveScheda);
    // Correzione del Designer (08/12 16:15): col PDF accanto «Apri la fattura» esce
    // dalla testa; sopra il PDF «Fattura P-…» e «Apri in una pagina nuova».
    registro.controlla('col PDF accanto: nella testa di F solo «Gira a…»', !(await F.pagina.$('#sf-apri-fattura')) && (await testo(F.pagina, '.sf-v-testa-comandi')).trim() === 'Gira a…', await testo(F.pagina, '.sf-v-testa-comandi'));
    const testaPdf = await F.pagina.evaluate(() => {
      const di = document.querySelector('#sf-pdf-di'); const b = document.querySelector('#sf-pdf-nuova');
      const r1 = di.getBoundingClientRect(); const r2 = b.getBoundingClientRect();
      return { di: di.innerText.trim(), nuova: b.innerText.trim(), visibile: !b.classList.contains('nascosto') && r2.width > 0, aDestra: r2.left > r1.right, stessaRiga: Math.abs((r1.top + r1.bottom) / 2 - (r2.top + r2.bottom) / 2) <= 4 };
    });
    registro.controlla(`sopra il PDF «${testaPdf.di}» a sinistra e «Apri in una pagina nuova» a destra`, /^Fattura P-\d+$/.test(testaPdf.di) && testaPdf.nuova === 'Apri in una pagina nuova' && testaPdf.visibile && testaPdf.aDestra && testaPdf.stessaRiga, JSON.stringify(testaPdf));
    // N3 (2° giro della prova): ricaricata la pagina, la stessa fattura; la
    // chiave (con la partita IVA) mai nell'indirizzo, che porta il numero di riga.
    const numeroPrima = (await testo(F.pagina, '#sf-scheda-fornitore')).trim();
    await F.pagina.reload();
    await F.pagina.waitForSelector('#sf-scheda-fornitore', { timeout: 20000 }).catch(() => {});
    await F.pagina.waitForFunction(() => /^Fattura P-\d+$/.test(((document.querySelector('#sf-pdf-di') || {}).innerText || '').trim()), null, { timeout: 20000 }).catch(() => {});
    const dopoRicarica = { url: F.pagina.url(), fornitore: (await testo(F.pagina, '#sf-scheda-fornitore').catch(() => '')).trim(), numero: (await testo(F.pagina, '#sf-pdf-di').catch(() => '')).trim() };
    // Revisore 0.62.0, punto 15: col numero della fattura, non solo col fornitore.
    registro.controlla(`N3: ricaricata la pagina resta la stessa fattura («${testaPdf.di}»), e l'indirizzo non ha la chiave`,
      /#\/stato-fatture\/scheda\?id=\d+$/.test(dopoRicarica.url) && dopoRicarica.fornitore === numeroPrima && dopoRicarica.numero === testaPdf.di && !dopoRicarica.url.includes(k1.Title), JSON.stringify(dopoRicarica));
    await F.pagina.click('#sf-gira-apri');
    await F.pagina.waitForSelector('#sf-gira-pannello #sf-gira-persona:not([disabled])', { timeout: 20000 });
    const scelte = await F.pagina.$$eval('#sf-gira-persona option', x => x.map(o => o.textContent));
    // R62 (prova a occhi nuovi, 2° giro): chi gira non compare fra i destinatari.
    registro.controlla('«A chi» parte da «Scegli…», ha chi ha la validazione accesa e non chi gira (R62)', scelte[0] === 'Scegli…' && ['Validatore Delta', 'Validatore Gamma'].every(n => scelte.includes(n)) && !scelte.some(n => n.startsWith('Amministratore di prova')), scelte.join(', '));
    const largoPannello = await F.pagina.$eval('#sf-gira-pannello', e => Math.round(e.getBoundingClientRect().width));
    registro.controlla(`il pannello entra da destra, 560 px (${largoPannello})`, largoPannello === 560);
    registro.controlla('«Gira la fattura» spento finché non si sceglie', await F.pagina.$eval('#sf-gira-invia', b => b.disabled));
    await F.pagina.selectOption('#sf-gira-persona', idDi('Validatore Gamma'));
    await F.pagina.fill('#sf-gira-nota', 'Controlla il trasporto, per favore.');
    await guarda(F, '03-gira-a', 1536, 864);
    // «Annulla» e «Gira la fattura» alti uguali, alla stessa altezza (Designer, 29/12/2026 17:48: erano 64 e 56).
    const dueAlti = await F.pagina.evaluate(() => ['#sf-gira-annulla', '#sf-gira-invia'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; }));
    registro.controlla('«Annulla» e «Gira la fattura» alti uguali e allineati', dueAlti[0].join() === dueAlti[1].join(), JSON.stringify(dueAlti));
    // Col pannello aperto «Valida» sta sotto il suo bordo: a certe larghezze ne usciva solo un pezzo, vicino ad «Annulla»
    // (29/12/2026). Finestra di 1332 con la barra di partenza, e barra al massimo (420) nelle fasce di PC. Senza scorrere:
    // «Valida» è il comando della pagina e si vede sempre (Designer, 17:48). Su 868e181 è rosso a 1280 e a 1366 con la
    // barra a 420: la scheda scendeva a 440 e «Non va bene» andava a capo.
    for (const [larghezza, barra] of [[1332, null], [1536, 420], [1280, null], [1280, 420], [1366, 420], [1536, null]]) {
      await F.pagina.evaluate(px => {
        if (px) {
          localStorage.setItem('llitalia.larghezze', JSON.stringify({ barra: { moduli: px } }));
          document.documentElement.style.setProperty('--larg-barra', `${px}px`);
        } else {
          localStorage.removeItem('llitalia.larghezze');
          document.documentElement.style.removeProperty('--larg-barra');
        }
      }, barra);
      // Un passo a un'altra misura: la barra si riadatta quando la finestra cambia.
      await F.pagina.setViewportSize({ width: larghezza - 10, height: 864 });
      await F.pagina.waitForTimeout(150);
      await F.pagina.setViewportSize({ width: larghezza, height: 864 });
      await F.pagina.waitForTimeout(300);
      const v = await F.pagina.evaluate(() => {
        const r = s => document.querySelector(s).getBoundingClientRect();
        const valida = document.querySelector('#sf-valida-invia');
        const a = r('#sf-valida-invia');
        const b = r('#sf-gira-annulla');
        // A 8 px dagli angoli: più vicino si cade fuori dall'arrotondamento (14 px).
        const punti = [[a.left + 8, a.top + 8], [a.right - 8, a.top + 8], [a.left + 8, a.bottom - 8], [a.right - 8, a.bottom - 8], [(a.left + a.right) / 2, (a.top + a.bottom) / 2]];
        return {
          scheda: Math.round(r('#sf-col-a').width), suUnaRiga: [...document.querySelectorAll('#sf-scelte .sf-v-scelta-parola')].every(x => x.getBoundingClientRect().height < 30),
          sotto: Math.round(r('#sf-col-a').bottom - a.bottom), scorsa: Math.round(document.querySelector('#sf-col-a').scrollTop),
          barra: Math.round(r('.barra-moduli').width), valida: [Math.round(a.left), Math.round(a.right)], pannello: Math.round(r('#sf-gira-pannello').left),
          intera: punti.every(([x, y]) => valida.contains(document.elementFromPoint(x, y))) && a.right <= r('#sf-gira-pannello').left,
          distanza: Math.round(Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom)),
        };
      });
      registro.controlla(`pannello aperto a ${larghezza}, barra ${barra || 'di partenza'}: «Valida» si vede intera e sta a ≥ 8 px da «Annulla»`, v.intera && v.distanza >= 8, JSON.stringify(v));
      registro.controlla(`a ${larghezza}, barra ${barra || 'di partenza'}: le tre scelte su una riga, «Valida» dentro la colonna senza scorrere`, v.suUnaRiga && v.sotto >= 0 && v.scorsa === 0, JSON.stringify(v));
    }
    await F.pagina.click('#sf-gira-invia');
    await F.pagina.waitForFunction(() => /Girata a Validatore Gamma\./.test((document.querySelector('#sf-gira-fatto') || {}).innerText || ''), null, { timeout: 20000 });
    registro.controlla('il pannello si chiude; «Girata a»: «Validatore Gamma girata il … · Da fare»', !(await F.pagina.$('#sf-gira-pannello')) && /Validatore Gamma\s*girata il \d\d\/\d\d\/\d{4} ·\s*Da fare/.test(await testo(F.pagina, '#sf-girate')), await testo(F.pagina, '#sf-girate'));
    registro.controlla('una riga di giro scritta nella lista delle validazioni, esito vuoto', vfinta.stato.righe.length === 1 && !vfinta.stato.righe[0].Esito && vfinta.stato.righe[0].Persona === 'Validatore Gamma', JSON.stringify(vfinta.stato.righe[0]));
    await guarda(F, '04-girata', 1536, 864);
    await F.pagina.click('#sf-gira-apri');
    await F.pagina.waitForSelector('#sf-gira-pannello #sf-gira-persona:not([disabled])', { timeout: 20000 });
    const conGia = await F.pagina.$$eval('#sf-gira-persona option', x => x.map(o => o.textContent));
    registro.controlla('nel menu «Validatore Gamma · già girata»', conGia.includes('Validatore Gamma · già girata'), conGia.join(', '));
    await F.pagina.selectOption('#sf-gira-persona', idDi('Validatore Gamma'));
    registro.controlla('scelta Gamma: «Già girata a Validatore Gamma il GG/MM/AAAA.» e «Gira la fattura» spento',
      /^Già girata a Validatore Gamma il \d\d\/\d\d\/\d{4}\.$/.test((await testo(F.pagina, '#sf-gira-esito')).trim()) && await F.pagina.$eval('#sf-gira-invia', b => b.disabled), await testo(F.pagina, '#sf-gira-esito'));
    await guarda(F, '05-gia-girata', 1536, 864);
    await F.pagina.keyboard.press('Escape');
    registro.controlla('Esc chiude il pannello', !(await F.pagina.$('#sf-gira-pannello')));
    // Una seconda fattura a Gamma, dalla ricerca.
    await vai(F, '#/stato-fatture', '#sf-fornitore');
    await F.pagina.fill('#sf-fornitore', k1.Title);
    await F.pagina.click('#sf-cerca');
    await F.pagina.waitForSelector('#sf-elenco .sf-apri-scheda', { timeout: 20000 });
    const seconda = await F.pagina.$$('#sf-elenco .sf-apri-scheda');
    await seconda[1].click();
    await F.pagina.waitForSelector('#sf-gira-apri', { timeout: 20000 });
    await F.pagina.click('#sf-gira-apri');
    await F.pagina.waitForSelector('#sf-gira-pannello #sf-gira-persona:not([disabled])', { timeout: 20000 });
    await F.pagina.selectOption('#sf-gira-persona', idDi('Validatore Gamma'));
    await F.pagina.click('#sf-gira-invia');
    await F.pagina.waitForFunction(() => /Girata a Validatore Gamma\./.test((document.querySelector('#sf-gira-fatto') || {}).innerText || ''), null, { timeout: 20000 });
    registro.controlla('due giri a Gamma', vfinta.stato.righe.length === 2);

    // --- 3 G valida ----------------------------------------------------------------------
    registro.titolo('3 Gamma valida: nota di Francesco, precedenti, PDF, errori al loro posto, conta l\'ultima');
    await vai(G, '#/stato-fatture/da-validare', '#sf-da-validare');
    await elencoPronto(G);
    registro.controlla('G: «Da fare 2»', /Da fare 2/.test(await testo(G.pagina, '[data-solo="da-fare"]')), await testo(G.pagina, '.sf-v-filtro'));
    const riga4 = await testo(G.pagina, '.sf-v-riga .sf-v-riga-4');
    registro.controlla('la riga dice «Validazione: Da fare» (esito con la sua etichetta)', /^Validazione:\s*Da fare/.test(riga4.trim()), riga4);
    registro.controlla('lo stato è la pillola, l\'esito il quadratino', Boolean(await G.pagina.$('.sf-v-riga .sf-stato')) && Boolean(await G.pagina.$('.sf-v-riga .sf-quadro-da-fare')));
    // P11 (0.62.0): «Da fare» è un quadrato pieno coi tre punti, non più tratteggiato.
    const daFareSegno = await G.pagina.$eval('.sf-v-riga .sf-quadro-da-fare', s => ({ pieno: s.querySelector('rect').getAttribute('fill') === 'currentColor', tratteggio: Boolean(s.querySelector('[stroke-dasharray]')), punti: s.querySelectorAll('.sf-quadro-punto').length }));
    registro.controlla('«Da fare»: quadrato pieno coi tre punti (P11)', daFareSegno.pieno && !daFareSegno.tratteggio && daFareSegno.punti === 3, JSON.stringify(daFareSegno));
    await guarda(G, '06-da-validare', 1536, 864);
    // La prima girata (con la nota) sta seconda: l'elenco va dalla girata più recente.
    const chiaveK1 = vfinta.stato.righe[0].Chiave;
    await G.pagina.click(`.sf-v-riga[data-chiave="${chiaveK1}"]`);
    await G.pagina.waitForSelector('#sf-valida', { timeout: 20000 });
    await pdfPronto(G);
    await G.pagina.waitForFunction(() => /2 di 2 da fare/.test((document.querySelector('#sf-posizione') || {}).innerText || ''), null, { timeout: 20000 });
    registro.controlla('«2 di 2 da fare», «‹ Precedente» acceso, «Successiva ›» spento',
      !(await G.pagina.$eval('#sf-prima', b => b.disabled)) && await G.pagina.$eval('#sf-dopo', b => b.disabled), await testo(G.pagina, '.sf-v-naviga'));
    const schedaG = await testo(G.pagina, '#sf-scheda-corpo');
    const precedenti = await G.pagina.$$eval('.sf-v-prec', x => x.length);
    const quante = (await testo(G.pagina, '.sf-v-prec-quante')).trim();
    registro.controlla(`G: «Girata da …» e la nota di Francesco; ${precedenti} precedenti (1–20); niente «Gira a…»`,
      /Girata da .+ il \d\d\/\d\d\/\d{4}/.test(schedaG) && /Controlla il trasporto, per favore\./.test(schedaG) && precedenti >= 1 && precedenti <= 20 && !(await G.pagina.$('#sf-gira-apri')), schedaG.slice(0, 200));
    registro.controlla(`la riga corta delle precedenti: «${quante}»`, /^\d+ fatture? · ultimi due anni e le aperte$/.test(quante));
    registro.controlla('le tre scelte senza niente scelto', (await G.pagina.$$eval('#sf-scelte [role="radio"][aria-checked="true"]', x => x.length)) === 0);
    registro.controlla('chi valida, col PDF accanto: nella testa nessun comando', !(await G.pagina.$('.sf-v-testa-comandi')) && !(await G.pagina.$('#sf-apri-fattura')));
    const giro = await G.pagina.evaluate(() => [...document.querySelectorAll('#sf-giro-mio > *')].map(e => e.className).join(','));
    registro.controlla('«Girata da … il …» e la nota in un riquadro solo', giro === 'sf-v-giro-chi,sf-v-giro-nota', giro);
    const fondoValida = await G.pagina.$eval('#sf-valida-invia', b => Math.round(b.getBoundingClientRect().bottom));
    console.log(`    (nota) «Valida» a 1536×864 finisce a ${fondoValida} px: ${fondoValida <= 864 ? 'entra senza scorrere' : 'serve scorrere'}`);
    await guarda(G, '07-scheda-chi-valida', 1536, 864);
    await G.pagina.click('#sf-valida-invia');
    await G.pagina.fill('#sf-valida-nota', 'x'.repeat(512));
    await G.pagina.click('#sf-valida-invia');
    registro.controlla('senza scelta: la frase sotto le tre scelte', (await testo(G.pagina, '#sf-scelte-errore')).trim() === 'Scegli Va bene, Da rivedere o Non va bene.');
    registro.controlla('nota lunga: la frase sotto la nota e «512 / 500»', /La nota è troppo lunga/.test(await testo(G.pagina, '#sf-nota-errore')) && (await testo(G.pagina, '#sf-conta-nota')).trim() === '512 / 500');
    const riga = await G.pagina.evaluate(() => { const a = document.querySelector('#sf-nota-errore .avviso').getBoundingClientRect(); const b = document.querySelector('#sf-conta-nota').getBoundingClientRect(); return { centri: Math.round(Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2)), aDestra: b.left >= a.right }; });
    registro.controlla(`il contatore sulla riga della frase, a destra (scarto ${riga.centri} px)`, riga.centri <= 2 && riga.aDestra, JSON.stringify(riga));
    await G.pagina.$eval('#sf-valida-scheda', e => e.scrollIntoView());
    await guarda(G, '08-errori-validazione', 1536, 864);
    registro.controlla('niente scritto con gli errori', vfinta.stato.righe.length === 2);
    // R60 (prova a occhi nuovi, 2° giro): «Non va bene» non si salva senza nota.
    await G.pagina.click('[data-esito="Non va bene"]');
    await G.pagina.fill('#sf-valida-nota', '   ');
    await G.pagina.click('#sf-valida-invia');
    await G.pagina.waitForTimeout(400);
    registro.controlla('«Non va bene» con la nota vuota: la frase sotto la nota, niente salvato (R60)',
      (await testo(G.pagina, '#sf-nota-errore')).trim() === 'Scrivi nella nota cosa non va.' && vfinta.stato.righe.length === 2 && !/Validazione salvata/.test(await testo(G.pagina, '#sf-valida-fatto')),
      `${(await testo(G.pagina, '#sf-nota-errore')).trim()} · righe ${vfinta.stato.righe.length}`);
    // Collaudo mobile 0.62.0: con «Non va bene» la nota non si dice «Facoltativa».
    const segnaposto = await G.pagina.$eval('#sf-valida-nota', t => t.getAttribute('placeholder') || '');
    registro.controlla('con «Non va bene» il segnaposto della nota non dice «Facoltativa»', segnaposto === 'Obbligatoria', segnaposto);
    await G.pagina.click('[data-esito="Da rivedere"]');
    const segnaposto2 = await G.pagina.$eval('#sf-valida-nota', t => t.getAttribute('placeholder') || '');
    registro.controlla('con «Da rivedere» torna «Facoltativa»', segnaposto2 === 'Facoltativa', segnaposto2);
    await G.pagina.fill('#sf-valida-nota', 'Il trasporto non era nel preventivo.');
    await G.pagina.click('#sf-valida-invia');
    await G.pagina.waitForFunction(() => /Validazione salvata\./.test((document.querySelector('#sf-valida-fatto') || {}).innerText || ''), null, { timeout: 20000 });
    registro.controlla('«Validazione salvata.», «Valida di nuovo», il modulo chiuso', Boolean(await G.pagina.$('#sf-valida-di-nuovo')) && await G.pagina.$eval('#sf-valida', f => f.classList.contains('nascosto')));
    registro.controlla('«Ultima:» col nuovo esito', /Ultima:\s*Da rivedere/.test(await testo(G.pagina, '.sf-v-ultima')), await testo(G.pagina, '.sf-v-ultima'));
    // Nella barra (V7): il segno dell'esito, la parola per i lettori di schermo.
    const rigaDopo = await G.pagina.$$eval('#barra-pezzo .sf-b-riga', x => x.map(r => ({ t: r.innerText, rivedere: Boolean(r.querySelector('.sf-quadro-da-rivedere')) })));
    registro.controlla('in elenco la riga dice «Da rivedere» e resta con «Da fare»', rigaDopo.length === 2 && rigaDopo.some(r => r.rivedere && /Da rivedere/.test(r.t)), JSON.stringify(rigaDopo));
    await G.pagina.$eval('#sf-valida-scheda', e => e.scrollIntoView());
    await guarda(G, '09-dopo-valida', 1536, 864);
    await G.pagina.click('#sf-valida-di-nuovo');
    await G.pagina.click('[data-esito="Va bene"]');
    await G.pagina.fill('#sf-valida-nota', '');
    await G.pagina.click('#sf-valida-invia');
    await G.pagina.waitForFunction(() => /Validazioni\s*2/.test((document.querySelector('#sf-storico-titolo') || {}).innerText || ''), null, { timeout: 20000 });
    const primo = await testo(G.pagina, '.sf-v-storico-ultima');
    registro.controlla('«Validazioni 2», la prima è «Ultima» con «Va bene»', /^Ultima\s*Va bene/.test(primo.trim()), primo);
    registro.controlla('lista delle validazioni: 4 righe (2 giri + 2), nessuna cancellata', vfinta.stato.righe.length === 4 && vfinta.stato.righe.filter(r => r.Esito).length === 2);
    await G.pagina.click('#sf-prima');
    await G.pagina.waitForFunction(() => /^1 di 2/.test((document.querySelector('#sf-posizione') || {}).innerText || ''), null, { timeout: 20000 });
    registro.controlla('«‹ Precedente» apre l\'altra: «1 di 2», «‹ Precedente» spento', await G.pagina.$eval('#sf-prima', b => b.disabled) && !(await G.pagina.$eval('#sf-dopo', b => b.disabled)));
    // Revisore, 09/12: la fattura appena validata ha il modulo chiuso («Valida
    // di nuovo»); quella aperta con «Precedente» è ancora da fare e deve avere
    // le tre scelte, vuote, senza la nota dell'altra.
    await G.pagina.waitForSelector('#sf-valida-scheda #sf-scelte', { timeout: 20000 });
    const modAltra = await G.pagina.evaluate(() => ({
      aperto: !document.querySelector('#sf-valida').classList.contains('nascosto'),
      diNuovo: Boolean(document.querySelector('#sf-valida-di-nuovo')),
      scelta: Boolean(document.querySelector('#sf-scelte [aria-checked="true"]')),
      nota: document.querySelector('#sf-valida-nota').value,
      riquadriValida: document.querySelectorAll('#sf-valida').length,
    }));
    registro.controlla('l\'altra fattura non eredita la validazione di prima: tre scelte, nessuna scelta, nota vuota',
      modAltra.aperto && !modAltra.diNuovo && !modAltra.scelta && modAltra.nota === '' && modAltra.riquadriValida === 1, JSON.stringify(modAltra));
    await guarda(G, '09b-precedente-spento', 1536, 864);

    // --- 4 D non vede ---------------------------------------------------------------------
    registro.titolo('4 Delta non vede le fatture girate a Gamma');
    await vai(D, '#/stato-fatture/da-validare', '#sf-da-validare');
    await elencoPronto(D);
    registro.controlla('D: «Da fare 0»', /Da fare 0/.test(await testo(D.pagina, '[data-solo="da-fare"]')));
    const chiaveG = vfinta.stato.righe[0].Chiave;
    registro.controlla('D: la scheda dal suo browser → non_girata', (await chiamaDa(D, 'scheda', { chiave: chiaveG })) === 'non_girata');
    registro.controlla('D: il PDF dal suo browser → non_girata', (await chiamaDa(D, 'copia', { chiave: chiaveG })) === 'non_girata');

    // --- 5 F vede l'esito, tre colonne ---------------------------------------------------
    registro.titolo('5 Francesco vede l\'esito di Gamma; tre colonne da 1900 px');
    await vai(F, '#/stato-fatture/da-validare', '#sf-da-validare');
    await elencoPronto(F);
    registro.controlla('F in «Girate» parte da «Da fare»', await F.pagina.$eval('[data-solo="da-fare"]', b => b.getAttribute('aria-pressed') === 'true'));
    await F.pagina.click('[data-solo="tutte"]');
    // La stessa fattura girata anche a Delta: in elenco due righe, una per persona.
    await F.pagina.click(`.sf-v-riga[data-chiave="${chiaveG}"]`);
    await F.pagina.waitForSelector('#sf-gira-apri', { timeout: 20000 });
    await F.pagina.click('#sf-gira-apri');
    await F.pagina.waitForSelector('#sf-gira-pannello #sf-gira-persona:not([disabled])', { timeout: 20000 });
    await F.pagina.selectOption('#sf-gira-persona', idDi('Validatore Delta'));
    await F.pagina.click('#sf-gira-invia');
    await F.pagina.waitForFunction(() => /Girata a Validatore Delta\./.test((document.querySelector('#sf-gira-fatto') || {}).innerText || ''), null, { timeout: 20000 });
    const girateDue = (await testo(F.pagina, '#sf-girate')).replace(/\s+/g, ' ');
    registro.controlla('«Girata a»: «girata il … · Va bene il …» per Gamma, «Da fare» per Delta', /Validatore Gamma girata il \d\d\/\d\d\/\d{4} · Va bene il \d\d\/\d\d\/\d{4}/.test(girateDue) && /Validatore Delta girata il \d\d\/\d\d\/\d{4} · Da fare/.test(girateDue), girateDue);
    // Nella barra (V7): «Tutte» per vedere anche la riga già validata.
    await F.pagina.click('#barra-pezzo [data-solo="tutte"]');
    await F.pagina.waitForFunction(k => document.querySelectorAll(`#barra-pezzo .sf-b-riga[data-chiave="${k}"]`).length === 2, chiaveG, { timeout: 20000 });
    const dueRighe = await F.pagina.$$eval(`#barra-pezzo .sf-b-riga[data-chiave="${chiaveG}"]`, x => x.map(r => r.innerText.replace(/\s+/g, ' ')));
    registro.controlla('la fattura girata a due: due righe, Gamma «Va bene» e Delta «Da fare»', dueRighe.length === 2 && dueRighe.some(r => /Validatore Gamma: Va bene/.test(r)) && dueRighe.some(r => /Validatore Delta: Da fare/.test(r)), dueRighe.join(' | '));
    // Per premere «Gira a…» la colonna è scorsa: «Precedente» può stare fuori vista, sopra il suo bordo, e la distanza
    // da «Indietro» si misurerebbe lo stesso. Si guarda la pagina com'è quando si apre.
    registro.dice('la colonna prima di guardare', await F.pagina.evaluate(() => {
      const c = document.querySelector('#sf-col-a');
      const q = document.querySelector('#sf-prima').getBoundingClientRect();
      const testo = `scorsa di ${Math.round(c.scrollTop)}, comincia a ${Math.round(c.getBoundingClientRect().top)}, «Precedente» da ${Math.round(q.top)} a ${Math.round(q.bottom)}`;
      c.scrollTop = 0;
      return testo;
    }));
    await guarda(F, '10b-girata-a-due', 1536, 864);
    const elencoF = await testo(F.pagina, '#sf-elenco');
    registro.controlla('F «Tutte»: «Validatore Gamma:» e «Va bene»', /Validatore Gamma:\s*Va bene/.test(elencoF), elencoF.replace(/\s+/g, ' ').slice(0, 200));
    await F.pagina.click('[data-solo="da-fare"]');
    await guarda(F, '10-girate-francesco', 1536, 864);
    await F.pagina.setViewportSize({ width: 1920, height: 1080 });
    await F.pagina.click(`#barra-pezzo .sf-b-riga[data-chiave="${chiaveG}"]`);
    await F.pagina.waitForSelector('#sf-girate', { timeout: 20000 });
    await pdfPronto(F);
    // Dalla 0.62.0 (V7) l'elenco sta nella barra a ogni larghezza da PC.
    const tre = await F.pagina.evaluate(() => ({
      striscia: Boolean(document.querySelector('#sf-striscia')),
      elenco: Math.round(document.querySelector('#barra-pezzo .sf-b').getBoundingClientRect().width),
      scheda: Math.round(document.querySelector('#sf-destra').getBoundingClientRect().width),
      pdf: Math.round(document.querySelector('#sf-fattura-colonna').getBoundingClientRect().width),
    }));
    registro.controlla('a 1920: elenco nella barra, scheda 560, PDF; niente striscia', !tre.striscia && tre.elenco >= 200 && Math.abs(tre.scheda - 560) <= 2 && tre.pdf > 400, JSON.stringify(tre));
    registro.controlla('Francesco vede lo storico di Gamma', /Validazioni\s*2/.test(await testo(F.pagina, '#sf-storico-titolo')));
    await guarda(F, '11-tre-colonne', 1920, 1080);
    await guarda(F, '11-tre-colonne', 2560, 1440);
    await F.pagina.setViewportSize({ width: 1536, height: 864 });
    await guarda(F, '12-forma-a-francesco', 1536, 864);

    // --- 5b Riquadri spostabili (0.62.0, core/riquadri.js) ----------------------------
    // PREVISIONE, scritta prima di girarlo: base «fattura,righe | pdf» e
    // «Disponi la pagina»; dentro il momento tre maniglie (Fattura, Righe, PDF),
    // i comandi «Disposizione di base», «Annulla», «Fatto», il contenuto inerte;
    // Righe trascinata col mouse sopra il PDF → «fattura | righe,pdf»; «Annulla»
    // torna alla base e non salva niente; «Disposizione di base» rimette la base
    // dentro il momento; «Fatto» salva per la fascia 1024–1619 e la disposizione
    // resta dopo una riapertura; da tastiera Invio, freccia a sinistra, Esc la
    // rimette dov'era, Invio, freccia, Invio la lascia, con l'annuncio; a 1920
    // (altra fascia) la base; salvata che non entra a 1280 → base e «La tua
    // disposizione non entra: c'è quella di base.»; salvata con un riquadro in
    // meno → base senza messaggi; sotto i 1024 nessun «Disponi la pagina».
    // Dal 29/12/2026, con la barra di sinistra che si allarga: finestra stretta
    // da 1536 a 1366 con la barra a 420 (che lì cede fino a 378: scheda 488, PDF
    // 420, stacco e margini) e niente di salvato → nessun avviso;
    // «Righe» salvata sopra il PDF → a 1366 base e la frase, e trascinando la
    // barra a 216 la salvata torna da sé e la frase sparisce; la salvata resta
    // scritta com'era, anche con «Disponi la pagina» e «Fatto» senza spostare
    // niente; trascinando la barra senza che la disposizione cambi il PDF non si
    // ricarica (0 caricamenti della cornice).
    registro.titolo('5b Riquadri spostabili nella scheda da PC');
    const CHIAVE_RQ = 'llitalia.riquadri.stato-fatture.scheda.1024-1619';
    const disposizione = () => F.pagina.evaluate(() => ['#sf-col-a', '#sf-col-b'].map(s => [...document.querySelector(s).children]
      .filter(e => e.dataset.riquadro).map(e => e.dataset.riquadro).join(',')).join(' | '));
    const salvata = () => F.pagina.evaluate(k => localStorage.getItem(k), CHIAVE_RQ);
    const riapriScheda = async () => {
      await vai(F, '#/stato-fatture/da-validare', '#sf-da-validare');
      await elencoPronto(F);
      await F.pagina.click('[data-solo="tutte"]');
      await F.pagina.waitForSelector(`.sf-v-riga[data-chiave="${chiaveG}"]`, { timeout: 20000 });
      await F.pagina.click(`.sf-v-riga[data-chiave="${chiaveG}"]`);
      await F.pagina.waitForSelector('#sf-girate', { timeout: 20000 });
    };
    const trascinaRighe = async () => {
      const m = await F.pagina.locator('.rq-maniglia[data-per="righe"]').boundingBox();
      const b = await F.pagina.locator('#sf-col-b').boundingBox();
      await F.pagina.mouse.move(m.x + 40, m.y + 28);
      await F.pagina.mouse.down();
      await F.pagina.mouse.move(b.x + 100, b.y + 30, { steps: 8 });
      await F.pagina.mouse.up();
      await F.pagina.waitForTimeout(200);
    };
    await F.pagina.evaluate(k => localStorage.removeItem(k), CHIAVE_RQ);
    await riapriScheda();
    const baseRq = await disposizione();
    registro.controlla('disposizione di base: Fattura e sotto Righe, PDF a destra', baseRq === 'fattura,righe | pdf', baseRq);
    registro.controlla('«Disponi la pagina» in testa alla pagina, nessuna maniglia fuori dal momento',
      (await testo(F.pagina, '#sf-rq-comandi')).trim() === 'Disponi la pagina' && (await F.pagina.$$('.rq-maniglia')).length === 0);
    await F.pagina.click('#rq-disponi');
    const momento = await F.pagina.evaluate(() => ({
      maniglie: [...document.querySelectorAll('.rq-maniglia')].map(m => m.innerText.trim()).join(','),
      comandi: [...document.querySelectorAll('#sf-rq-comandi .btn')].map(b => b.innerText.trim()).join(','),
      inerte: document.querySelector('#sf-destra').inert && document.querySelector('#sf-righe-posto').inert && document.querySelector('#sf-fattura-colonna').inert,
    }));
    registro.controlla('nel momento: maniglie Fattura, Righe, PDF; «Disposizione di base», «Annulla», «Fatto»; il contenuto non si tocca',
      momento.maniglie === 'Fattura,Righe,PDF' && momento.comandi === 'Disposizione di base,Annulla,Fatto' && momento.inerte, JSON.stringify(momento));
    await trascinaRighe();
    await guarda(F, '12b-riquadri-spostati', 1536, 864);
    const spostata = await disposizione();
    registro.controlla('col mouse: Righe sopra il PDF', spostata === 'fattura | righe,pdf', spostata);
    await F.pagina.click('#rq-annulla');
    registro.controlla('«Annulla»: torna com\'era e non salva niente', (await disposizione()) === baseRq && (await salvata()) === null && (await F.pagina.$$('.rq-maniglia')).length === 0,
      `${await disposizione()} · ${await salvata()}`);
    await F.pagina.click('#rq-disponi');
    await trascinaRighe();
    await F.pagina.click('#rq-base');
    registro.controlla('«Disposizione di base» la rimette subito, ancora dentro il momento', (await disposizione()) === baseRq && (await F.pagina.$$('.rq-maniglia')).length === 3);
    await trascinaRighe();
    await F.pagina.click('#rq-fatto');
    const dopoFatto = await salvata();
    registro.controlla('«Fatto» salva per la fascia 1024–1619, sul dispositivo',
      dopoFatto === JSON.stringify({ riquadri: ['fattura', 'righe', 'pdf'], colonne: { a: ['fattura'], b: ['righe', 'pdf'] } }), dopoFatto);
    await riapriScheda();
    registro.controlla('riaperta la scheda, la disposizione resta', (await disposizione()) === 'fattura | righe,pdf', await disposizione());
    registro.controlla('la validazione resta attaccata a Righe e funziona da dove sta', await F.pagina.evaluate(() =>
      Boolean(document.querySelector('#sf-col-b #sf-righe-posto #sf-righe-fattura')) && !document.querySelector('#sf-righe-posto').inert));

    // Da tastiera.
    await F.pagina.click('#rq-disponi');
    await F.pagina.focus('.rq-maniglia[data-per="righe"]');
    await F.pagina.keyboard.press('Enter');
    await F.pagina.keyboard.press('ArrowLeft');
    const conFreccia = await disposizione();
    const annuncio = await F.pagina.waitForFunction(() => {
      const t = (document.querySelector('.rq-annuncio') || {}).textContent || '';
      return /colonna 1 di 2/.test(t) ? t : false;
    }, null, { timeout: 3000 }).then(h => h.jsonValue()).catch(() => '');
    await F.pagina.keyboard.press('Escape');
    const conEsc = await disposizione();
    registro.controlla('tastiera: Invio prende, la freccia a sinistra porta Righe nella colonna 1 e lo annuncia, Esc la rimette dov\'era',
      conFreccia === 'righe,fattura | pdf' && /Righe: colonna 1 di 2/.test(annuncio) && conEsc === 'fattura | righe,pdf', `${conFreccia} · «${annuncio}» · ${conEsc}`);
    await F.pagina.keyboard.press('Enter');
    await F.pagina.keyboard.press('ArrowLeft');
    await F.pagina.keyboard.press('ArrowDown');
    await F.pagina.keyboard.press('Enter');
    await F.pagina.click('#rq-fatto');
    registro.controlla('tastiera: Invio, freccia a sinistra, freccia giù, Invio, «Fatto» → la base', (await disposizione()) === baseRq && JSON.parse(await salvata()).colonne.a.join(',') === 'fattura,righe', await salvata());

    // Un'altra fascia, una salvata che non entra, una con un riquadro in meno.
    await F.pagina.evaluate(k => localStorage.setItem(k, JSON.stringify({ riquadri: ['fattura', 'righe', 'pdf'], colonne: { a: ['righe'], b: ['fattura', 'pdf'] } })), CHIAVE_RQ);
    await F.pagina.setViewportSize({ width: 1920, height: 1080 });
    await riapriScheda();
    registro.controlla('a 1920 (fascia da 1620) vale la base: la salvata è della fascia 1024–1619', (await disposizione()) === baseRq, await disposizione());
    await F.pagina.setViewportSize({ width: 1280, height: 800 });
    await riapriScheda();
    const nonEntra = { disp: await disposizione(), avviso: (await testo(F.pagina, '#sf-rq-avvisi')).trim() };
    registro.controlla('a 1280 la salvata non entra (Fattura nella colonna del PDF): base e la frase', nonEntra.disp === baseRq && nonEntra.avviso === 'La tua disposizione non entra: c’è quella di base.', JSON.stringify(nonEntra));
    // La barra di sinistra allargata a mano (29/12/2026).
    {
      const barraA = px => F.pagina.evaluate(x => {
        if (x) localStorage.setItem('llitalia.larghezze', JSON.stringify({ barra: { moduli: x } }));
        else localStorage.removeItem('llitalia.larghezze');
      }, px);
      const trascinaBarra = async x => {
        const m = await F.pagina.locator('.barra-maniglia').boundingBox();
        await F.pagina.mouse.move(m.x + m.width / 2, m.y + 300);
        await F.pagina.mouse.down();
        await F.pagina.mouse.move(m.x + m.width / 2 + x, m.y + 300, { steps: 8 });
        await F.pagina.mouse.up();
        await F.pagina.waitForTimeout(500);
      };
      const stato = async () => ({
        disp: await disposizione(),
        avviso: (await testo(F.pagina, '#sf-rq-avvisi')).trim(),
        barra: await F.pagina.$eval('.barra-moduli', x => Math.round(x.getBoundingClientRect().width)),
        salvata: await salvata(),
      });
      // Qui la causa è la barra: con quella di partenza entrerebbe (Designer, 29/12/2026 19:38).
      const FRASE = 'Con la barra così larga la tua disposizione non entra: stringila e torna.';
      const SPOSTATA = JSON.stringify({ riquadri: ['fattura', 'righe', 'pdf'], colonne: { a: ['fattura'], b: ['righe', 'pdf'] } });
      const finestra = async larghezza => { await F.pagina.setViewportSize({ width: larghezza, height: 864 }); await F.pagina.waitForTimeout(500); };
      // Quante volte, da qui in poi, la cornice del PDF si carica o viene rimessa nella pagina (che la ricarica sempre).
      const contaPdf = () => F.pagina.evaluate(() => {
        const cornice = document.querySelector('#sf-pdf');
        window.pdfRicaricato = 0;
        cornice.addEventListener('load', () => { window.pdfRicaricato += 1; });
        new MutationObserver(righe => { for (const r of righe) for (const n of r.addedNodes) if (n.contains(cornice)) window.pdfRicaricato += 1; })
          .observe(document.querySelector('#sf-colonne'), { childList: true, subtree: true });
      });
      const caricati = () => F.pagina.evaluate(() => window.pdfRicaricato);

      await F.pagina.evaluate(k => localStorage.removeItem(k), CHIAVE_RQ);
      await barraA(420);
      await finestra(1536);
      await riapriScheda();
      await finestra(1366);
      const maiScelta = await stato();
      registro.controlla('barra a 420, finestra da 1536 a 1366, niente di salvato: base e nessun avviso', maiScelta.barra === 378 && maiScelta.disp === baseRq && maiScelta.avviso === '' && maiScelta.salvata === null, JSON.stringify(maiScelta));

      // A 1560 la colonna del PDF è 500: «Righe», con le tre scelte, ne vuole 488.
      await F.pagina.evaluate(([k, v]) => localStorage.setItem(k, v), [CHIAVE_RQ, SPOSTATA]);
      await finestra(1560);
      await riapriScheda();
      const larga = await stato();
      await finestra(1366);
      const stretta = await stato();
      registro.controlla('salvata con Righe sopra il PDF: a 1560 c\'è, a 1366 non entra → base e la frase', larga.disp === 'fattura | righe,pdf' && larga.avviso === '' && stretta.disp === baseRq && stretta.avviso === FRASE, `${JSON.stringify(larga)} → ${JSON.stringify(stretta)}`);
      await F.pagina.click('#rq-disponi');
      await F.pagina.click('#rq-fatto');
      const senzaSpostare = await stato();
      registro.controlla('«Fatto» senza spostare niente non riscrive la salvata', senzaSpostare.salvata === SPOSTATA, senzaSpostare.salvata);
      await trascinaBarra(216 - stretta.barra);
      const tornata = await stato();
      registro.controlla('trascinata la barra a 216, la salvata torna da sé e la frase sparisce; è scritta com\'era', tornata.barra <= 220 && tornata.disp === 'fattura | righe,pdf' && tornata.avviso === '' && tornata.salvata === SPOSTATA, JSON.stringify(tornata));

      // Il PDF: spostare un riquadro lo ricarica, trascinare la barra no.
      await F.pagina.evaluate(k => localStorage.removeItem(k), CHIAVE_RQ);
      await barraA(null);
      await finestra(1536);
      await riapriScheda();
      await pdfPronto(F);
      await F.pagina.waitForTimeout(500);
      const primaDiMuovere = await stato();
      await contaPdf();
      await trascinaBarra(120);
      await trascinaBarra(-80);
      const mossa = await stato();
      const conLaBarra = await caricati();
      registro.controlla('trascinando la barra, la disposizione non cambia e il PDF non si ricarica', primaDiMuovere.barra === 216 && Math.abs(mossa.barra - 256) <= 3 && mossa.disp === baseRq && conLaBarra === 0, `${conLaBarra} caricamenti, ${JSON.stringify(mossa)}`);
      // La misura vede davvero un PDF ricaricato: rimesso nella pagina, si ricarica.
      await F.pagina.evaluate(() => { const e = document.querySelector('#sf-rq-pdf'); e.parentElement.append(e); });
      await F.pagina.waitForTimeout(500);
      registro.controlla('la misura vede un PDF ricaricato, quando il riquadro si sposta', (await caricati()) >= 1, `${await caricati()} caricamenti`);
      await barraA(null);
    }
    await F.pagina.evaluate(k => localStorage.setItem(k, JSON.stringify({ riquadri: ['fattura', 'pdf'], colonne: { a: ['pdf'], b: ['fattura'] } })), CHIAVE_RQ);
    await F.pagina.setViewportSize({ width: 1536, height: 864 });
    await riapriScheda();
    registro.controlla('salvata con un riquadro in meno: base, senza messaggi', (await disposizione()) === baseRq && (await testo(F.pagina, '#sf-rq-avvisi')).trim() === '', await disposizione());
    // Revisore, 09/12: una salvata malformata (una colonna non è un elenco) non
    // rompe la scheda; un trascinamento interrotto da un cambio di fascia non
    // perde il riquadro.
    await F.pagina.evaluate(k => localStorage.setItem(k, JSON.stringify({ riquadri: ['fattura', 'righe', 'pdf'], colonne: { a: 'fattura', b: ['righe', 'pdf'] } })), CHIAVE_RQ);
    await riapriScheda();
    registro.controlla('salvata malformata: base, la scheda si apre', (await disposizione()) === baseRq, await disposizione());
    await F.pagina.evaluate(k => localStorage.removeItem(k), CHIAVE_RQ);
    await F.pagina.click('#rq-disponi');
    {
      const m = await F.pagina.locator('.rq-maniglia[data-per="righe"]').boundingBox();
      const b = await F.pagina.locator('#sf-col-b').boundingBox();
      await F.pagina.mouse.move(m.x + 40, m.y + 28);
      await F.pagina.mouse.down();
      await F.pagina.mouse.move(b.x + 100, b.y + 30, { steps: 6 });
      await F.pagina.setViewportSize({ width: 1700, height: 900 });
      await F.pagina.waitForTimeout(400);
      await F.pagina.mouse.up();
    }
    const interrotto = await F.pagina.evaluate(() => ({
      disp: ['#sf-col-a', '#sf-col-b'].map(s => [...document.querySelector(s).children].filter(e => e.dataset.riquadro).map(e => e.dataset.riquadro).join(',')).join(' | '),
      nascosti: document.querySelectorAll('.rq-in-viaggio').length,
      resti: document.querySelectorAll('.rq-fantasma, .rq-partenza, .rq-posto').length,
      maniglie: document.querySelectorAll('.rq-maniglia').length,
      // Fuori dal momento «Righe» non fa scatola: si guarda ciò che c'è dentro.
      righeVisibili: document.querySelector('#sf-valida-scheda').getClientRects().length > 0,
    }));
    registro.controlla('trascinamento interrotto dal cambio di fascia: base, nessun riquadro nascosto, nessun resto',
      interrotto.disp === baseRq && interrotto.nascosti === 0 && interrotto.resti === 0 && interrotto.maniglie === 0 && interrotto.righeVisibili, JSON.stringify(interrotto));
    await F.pagina.setViewportSize({ width: 1000, height: 800 });
    await F.pagina.waitForTimeout(300);
    registro.controlla('sotto i 1024 niente «Disponi la pagina»', !(await F.pagina.$('#rq-disponi')));
    await F.pagina.evaluate(k => localStorage.removeItem(k), CHIAVE_RQ);
    await F.pagina.setViewportSize({ width: 1536, height: 864 });

    // --- 6 I casi del PDF ---------------------------------------------------------------
    registro.titolo('6 I casi del PDF, ognuno con la sua frase');
    copieFinte.guasto = 'grande';
    await vai(F, '#/stato-fatture/da-validare', '#sf-da-validare');
    await elencoPronto(F);
    await F.pagina.click('[data-solo="tutte"]');
    await F.pagina.click('.sf-v-riga');
    await F.pagina.waitForFunction(() => /troppo pesante/.test((document.querySelector('#sf-pdf-esito') || {}).innerText || ''), null, { timeout: 20000 });
    registro.controlla('F, troppo pesante: la frase e «Apri in una pagina nuova»', /aprila in una pagina nuova\./.test(await testo(F.pagina, '#sf-pdf-esito')) && Boolean(await F.pagina.$('a#sf-pdf-pagina[target="_blank"]')), await testo(F.pagina, '#sf-pdf-esito'));
    await guarda(F, '13-pdf-troppo-pesante', 1536, 864);
    copieFinte.guasto = 'nonpdf';
    await vai(G, '#/stato-fatture/da-validare', '#sf-da-validare');
    await elencoPronto(G);
    await G.pagina.click('[data-solo="tutte"]');
    await G.pagina.click('.sf-v-riga');
    await G.pagina.waitForFunction(() => /non è un PDF/.test((document.querySelector('#sf-pdf-esito') || {}).innerText || ''), null, { timeout: 20000 });
    registro.controlla('G, non PDF: «La copia non è un PDF: avvisa Francesco.» senza comando', (await testo(G.pagina, '#sf-pdf-esito')).trim() === 'La copia non è un PDF: avvisa Francesco.' && !(await G.pagina.$('#sf-pdf-pagina')), await testo(G.pagina, '#sf-pdf-esito'));
    await guarda(G, '14-pdf-non-pdf', 1536, 864);
    copieFinte.guasto = null;

    // --- 7 Telefono ------------------------------------------------------------------------
    registro.titolo('7 Al telefono: chi valida sì, «Gira a…» no');
    const Gt = await dispositivo('Gt', 'Validatore Gamma', { opzioni: TELEFONO });
    await vai(Gt, '#/stato-fatture/da-validare', '#sf-da-validare');
    await elencoPronto(Gt);
    registro.controlla('G al telefono parte da «Da fare»', await Gt.pagina.$eval('[data-solo="da-fare"]', b => b.getAttribute('aria-pressed') === 'true'));
    await guarda(Gt, '15-da-validare-telefono', 390, 844);
    await guarda(Gt, '15-da-validare-telefono', 360, 780);
    await Gt.pagina.setViewportSize({ width: 390, height: 844 });
    await Gt.pagina.click('[data-solo="tutte"]');
    registro.controlla('G al telefono: elenco di righe, niente colonne', !(await Gt.pagina.$('.sf-v-colonne')) && (await Gt.pagina.$$('.sf-v-riga')).length === 2);
    await Gt.pagina.setViewportSize({ width: 390, height: 844 });
    await Gt.pagina.click('.sf-v-riga');
    await Gt.pagina.waitForSelector('#sf-valida', { timeout: 20000 });
    const misure = await Gt.pagina.evaluate(() => {
      const tasti = [...document.querySelectorAll('#sf-scelte [role="radio"]')].map(b => b.getBoundingClientRect());
      const valida = document.querySelector('#sf-valida-invia').getBoundingClientRect();
      const modulo = document.querySelector('#sf-valida').getBoundingClientRect();
      return { colonna: tasti.every((r, i) => i === 0 || r.top >= tasti[i - 1].bottom), valida: Math.round(valida.width), modulo: Math.round(modulo.width) };
    });
    registro.controlla('scelte una sotto l\'altra, «Valida» a tutta larghezza', misure.colonna && Math.abs(misure.valida - misure.modulo) <= 2, JSON.stringify(misure));
    // Dalla 0.64.0 «Torna all'elenco» non c'è più: si torna con l'«Indietro» della shell.
    registro.controlla('niente «Torna all\'elenco», c\'è «Indietro»; c\'è «Apri la fattura»', !(await Gt.pagina.$('#sf-torna')) && (await testo(Gt.pagina, '#indietro')).trim() === 'Indietro' && Boolean(await Gt.pagina.$('#sf-apri-fattura')));
    await guarda(Gt, '16-scheda-telefono', 390, 844);
    await guarda(Gt, '16-scheda-telefono', 360, 780);
    const Ft = await dispositivo('Ft', 'Amministratore di prova', { opzioni: TELEFONO, amministra: true });
    await vai(Ft, '#/stato-fatture/da-validare', '#sf-da-validare');
    await elencoPronto(Ft);
    await Ft.pagina.click('[data-solo="tutte"]');
    await Ft.pagina.click('.sf-v-riga');
    await Ft.pagina.waitForSelector('#sf-girate', { timeout: 20000 });
    registro.controlla('F al telefono: niente «Gira a…», «Le fatture si girano dal PC.»', !(await Ft.pagina.$('#sf-gira-apri')) && (await testo(Ft.pagina, '#sf-gira-pc')).trim() === 'Le fatture si girano dal PC.');

    // --- 8 Niente copie -------------------------------------------------------------------
    registro.titolo('8 Niente copie e nessuna chiave negli indirizzi');
    for (const [nome, t] of [['F', F], ['G', G], ['D', D], ['Gt', Gt], ['Ft', Ft]]) {
      const copieTrovate = await t.pagina.evaluate(async () => {
        const ls = JSON.stringify({ ...localStorage });
        // Le risposte della funzione, non i file del modulo che il service worker tiene (come il 42).
        const cache = [];
        for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) {
          const u = new URL(r.url);
          if (/\/stato-fatture(\?|$)/.test(u.pathname + u.search.slice(0, 1))) cache.push(r.url);
        }
        let idb = false;
        for (const d of await indexedDB.databases()) {
          const db = await new Promise(r => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result); q.onerror = () => r(null); });
          if (!db) continue;
          for (const s of db.objectStoreNames) {
            const tutto = await new Promise(r => { const g = db.transaction(s).objectStore(s).getAll(); g.onsuccess = () => r(g.result); g.onerror = () => r([]); });
            if (/Fornitore di prova|ZZPROVA|%PDF/.test(JSON.stringify(tutto, (k, v) => (v instanceof Blob ? '' : v)))) idb = true;
          }
          db.close();
        }
        return { ls: /Fornitore di prova|ZZPROVA/.test(ls), idb, cache: cache.length };
      });
      registro.controlla(`${nome}: 0 dati di fatture in localStorage e IndexedDB, 0 risposte in cache`, !copieTrovate.ls && !copieTrovate.idb && copieTrovate.cache === 0, JSON.stringify(copieTrovate));
      registro.controlla(`${nome}: nessuna chiave di fattura negli indirizzi (${t.indirizzi.length} visti)`, t.indirizzi.every(u => !/ZZPROVA|TD01/.test(decodeURIComponent(u))), t.indirizzi.filter(u => /ZZPROVA/.test(u)).join(' '));
    }

    // --- 9 Gestionale -------------------------------------------------------------------
    registro.titolo('9 Il gestionale ha l\'interruttore «Validazione fatture»');
    await vai(F, '#/gestione', '#gestione');
    // Da PC l'elenco è a pulsanti e la persona si apre a destra (.g-persona).
    const idG = idDi('Validatore Gamma');
    await F.pagina.click(`button[data-apri="${idG}"]`);
    const box = `.g-persona[data-persona="${idG}"]`;
    await F.pagina.waitForSelector(box, { timeout: 20000 });
    const testoBox = await testo(F.pagina, box);
    const acceso = await F.pagina.$eval(`${box} input[data-gruppo="moduli"][data-chiave="validazione-fatture"]`, i => i.checked).catch(() => null);
    registro.controlla('nella persona: «Validazione fatture», acceso', /Validazione fatture/.test(testoBox) && acceso === true, `${acceso} — ${testoBox.slice(0, 160)}`);

    // --- 10 Console ----------------------------------------------------------------------
    registro.controlla('i PDF letti dalla funzione, mai da altri', copieFinte.letti > 0);
    registro.controlla('registro delle funzioni: solo i guasti voluti del PDF', registroFunzioni.every(r => /^copia: /.test(r)), registroFunzioni.join(' | '));
    // Attesi: i 403 di Delta (caso 4), il 413 e il 502 dei casi del PDF (caso 6).
    registro.controllaConsole(tutti.flatMap(t => t.errori), ['status of 403 (Forbidden)', 'status of 413', 'status of 502']);
    for (const t of tutti) await t.contesto.close().catch(() => {});
  },
};
