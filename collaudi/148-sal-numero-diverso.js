// Collaudo 148 — SAL, il numero nel conteggio diverso da quello del SAL emesso (consegna del 29/12/2026): una voce in più in
// «Da guardare» prima di mandare il SAL (scheda del SAL emesso, anteprima, passo 4 della pagina). Avvisa e non blocca.
// Funzioni VERE (identità, accesso, SAL) su liste finte con DATI INVENTATI (funzioni/collaudi/liste-sal-finte.js): Alfa 1
// (lavori, SAL 13) è del conteggio «emesso» (SAL 12); Beta 1, reso noleggio dello stesso cantiere (SAL 3), del conteggio B (3).
//
// PREVISIONE, scritta prima di girarlo (sul codice di prima: rosso da tutti i controlli che cercano la voce):
//   1  pagina al passo 4, numeri diversi e niente dal giro: «Da guardare: al controllo era il SAL n. 12, adesso è il SAL
//      n. 13», pulsante acceso; anche nell'anteprima;
//   2  scheda del SAL emesso: la stessa voce sopra «Invia al fornitore» e nell'anteprima;
//   3  con cinque voci del giro: «Da guardare · 6», la nostra in testa, «Altre 3 ›»;
//   4  il giro ha già scritto la stessa frase: una sola volta («Da guardare · 2», non 3);
//   5  noleggio e lavori dello stesso cantiere: il noleggio (3 e 3) non ha niente, i lavori sì, ognuno col suo numero;
//   6  numeri uguali, manca il numero del conteggio, manca quello dell'emesso: niente;
//   7  conteggio non agganciato: niente; conteggio non letto: solo «Non leggo…»;
//   8  già inviato: niente; con «Invia di nuovo» la voce torna nell'anteprima;
//   9  «Invia al fornitore» con i numeri diversi parte lo stesso;
//  10  a 1366 e 390: niente di lato; nessun errore in console (oltre al 502 voluto).
//  11  (Designer, 29/12/2026 09:23; rosso su 2c22b8a) «n.» e il numero del SAL non si separano a fine riga, nemmeno nel
//      titolo: a 390, 375 e 360, nella pagina, nella scheda, nell'anteprima, in «Da fare» e nello Storico.
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-148-numero';
const PC = { viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const spazi = t => String(t || '').replace(/\s+/g, ' ').trim();
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];

const ALFA1 = '202610151200SalProvaAlfa1';
const ALFA2 = '202611201200SalProvaAlfa2';
const BETA1 = '202612011200SalProvaBeta1';

const PRONTO = 'SAL n. 12 pronto il 15/10 alle 17:00.';
const VOCE = 'al controllo era il SAL n. 12, adesso è il SAL n. 13';
const CINQUE = [
  'riga 1: controlla fase, attività e lavorazione',
  'riga 2 contestata, non è nel SAL',
  'riga aggiunta «Voce di prova»: manca la posizione',
  'il periodo finisce il 30/11/2026, dopo la data di contabilità (29/11/2026)',
  'il totale è uguale a quello del SAL n. 11 (1.500,00 €), le righe no',
];
const maiuscola = s => s.charAt(0).toUpperCase() + s.slice(1);

// Tavole (leve SCHERMATE e TIMBRO).
const tavola = async (p, nome, larghezza) => {
  if (!process.env.SCHERMATE) return;
  fs.mkdirSync(process.env.SCHERMATE, { recursive: true });
  await p.screenshot({ path: path.join(process.env.SCHERMATE, `AppTavolaNumeroSalDiverso${nome}${larghezza}${process.env.TIMBRO || ''}Claude.png`), fullPage: true });
};

module.exports = {
  nome: 'SAL: il numero nel conteggio diverso da quello del SAL emesso',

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
    const { CHIAVE_A, CHIAVE_B, CHIAVE_EMESSO } = finteMod;

    const finte = finteMod.creaListeSalFinte();
    finte.stato.invio = true;
    const d = finte.dati;
    const salDi = id => d.SalEmessiSalProva.find(r => r.Title === id);
    const conteggio = chiave => d.ConteggiSalProva.find(r => r.Title === chiave);
    const motivo = (chiave, t) => { conteggio(chiave).MotivoStato = t; };
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama });
    const sal = creaSal({ identita, liste, token: TOKEN });
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    let schedaRotta = false;
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/sal') && schedaRotta && dati && dati.azione === 'scheda') return { stato: 502, corpo: { esito: 'errore_lista', lista: 'conteggi' } };
      if (url.startsWith('/sal')) return sal.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, opzioni = PC) {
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
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi('Amministratore di prova') });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(200);
    };
    const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;
    const emesso = id => `#/sal/emesso?id=${id}`;
    const conta = (p, sel) => p.$$eval(sel, x => x.length).catch(() => 0);
    const visibili = p => p.$$eval('#sal-da-guardare .sal-dg-voce', x => x.filter(v => v.offsetParent !== null).map(v => v.innerText.trim()));
    const tutteLeVoci = p => p.$$eval('#sal-da-guardare .sal-dg-voce', x => x.map(v => v.textContent.trim())).catch(() => []);
    const guardare = async p => spazi(await testo(p, '#sal-da-guardare'));
    const UNA = `▲ Da guardare: ${VOCE}`;

    // Alfa 1 (lavori, SAL 13) sul conteggio «emesso» (SAL 12); Beta 1 diventa il noleggio dello stesso cantiere, SAL 3 come il conteggio B.
    Object.assign(conteggio(CHIAVE_EMESSO), { NumeroSal: 12 });
    Object.assign(salDi(ALFA1), { NumeroSal: 13, ChiaveConteggio: CHIAVE_EMESSO, EmessoIl: '2026-11-25T15:00:00Z' });
    Object.assign(conteggio(CHIAVE_B), { NumeroSal: 3, Commessa: 'SNZ2.2', Stato: 'Emesso' });
    Object.assign(salDi(BETA1), {
      NumeroSal: 3, Commessa: 'SNZ2.2', Genere: 'Noleggio', SerieSal: 'Noleggio di prova', ChiaveConteggio: CHIAVE_B,
      EmessoIl: '2026-11-26T15:00:00Z', InvioA: 'A: ufficio@beta-prova.invalid',
    });
    // Alfa 2 (già inviato) sul conteggio A, con numeri diversi.
    Object.assign(conteggio(CHIAVE_A), { NumeroSal: 12, Stato: 'Emesso' });
    Object.assign(salDi(ALFA2), { NumeroSal: 13, ChiaveConteggio: CHIAVE_A });
    motivo(CHIAVE_EMESSO, PRONTO); motivo(CHIAVE_B, ''); motivo(CHIAVE_A, '');

    const F = await dispositivo('F');
    const f = F.pagina;

    // --- 1 Passo 4 ------------------------------------------------------------------------------------
    registro.titolo('1 Pagina al passo 4: numeri diversi');
    await vai(F, scheda(CHIAVE_EMESSO), '#sal-manda-subito');
    registro.controlla(`«${UNA}»`, (await guardare(f)) === UNA, await guardare(f));
    registro.controlla('sopra il pulsante, che resta acceso', (await conta(f, '#sal-da-guardare ~ * #sal-manda-subito')) === 1 && !(await f.$eval('#sal-manda-subito', b => b.disabled)));
    await tavola(f, 'Passo4', 1366);
    await f.click('#sal-manda');
    await f.waitForSelector('#sal-anteprima', { timeout: 5000 });
    registro.controlla('anche nell\'anteprima', (await guardare(f)) === UNA, await guardare(f));

    // --- 2 Scheda del SAL emesso ----------------------------------------------------------------------
    registro.titolo('2 Scheda del SAL emesso');
    await vai(F, emesso(ALFA1), '#sal-manda');
    registro.controlla('la stessa voce, sopra «Invia al fornitore»', (await guardare(f)) === UNA, await guardare(f));
    await f.click('#sal-manda');
    await f.waitForSelector('#sal-anteprima', { timeout: 5000 });
    registro.controlla('e nell\'anteprima', (await guardare(f)) === UNA, await guardare(f));

    // --- 3 Con le voci del giro -----------------------------------------------------------------------
    registro.titolo('3 Cinque voci del giro: «Da guardare · 6»');
    motivo(CHIAVE_EMESSO, `${PRONTO} Da guardare: ${CINQUE.join('; ')}.`);
    await vai(F, emesso(ALFA1), '#sal-manda');
    registro.controlla('«Da guardare · 6» e «Altre 3 ›»', /Da guardare · 6/.test(await guardare(f)) && spazi(await testo(f, '#sal-dg-altre')) === 'Altre 3 ›', `${await guardare(f)} | ${await testo(f, '#sal-dg-altre')}`);
    registro.controlla('la nostra in testa, con la maiuscola', (await visibili(f))[0] === maiuscola(VOCE), JSON.stringify(await visibili(f)));
    await tavola(f, 'SchedaEmessoSeiVoci', 1366);

    // --- 4 La stessa voce già scritta dal giro ---------------------------------------------------------
    registro.titolo('4 Il giro l\'ha già scritta: una volta sola');
    motivo(CHIAVE_EMESSO, `${PRONTO} Da guardare: ${CINQUE[1]}; ${maiuscola(VOCE)}.`);
    await vai(F, emesso(ALFA1), '#sal-manda');
    const voci = await tutteLeVoci(f);
    registro.controlla('«Da guardare · 2», la frase una sola volta', /Da guardare · 2/.test(await guardare(f)) && voci.filter(v => v.toLowerCase() === VOCE.toLowerCase()).length === 1, JSON.stringify(voci));

    // --- 5 Noleggio e lavori dello stesso cantiere -----------------------------------------------------
    registro.titolo('5 Noleggio e lavori dello stesso cantiere, ognuno col suo numero');
    motivo(CHIAVE_EMESSO, PRONTO);
    await vai(F, emesso(BETA1), '#sal-manda');
    registro.controlla('il noleggio (3 e 3): niente', (await conta(f, '#sal-da-guardare')) === 0, await guardare(f));
    await vai(F, scheda(CHIAVE_B), '#sal-manda-subito');
    registro.controlla('anche al passo 4 del noleggio: niente', (await conta(f, '#sal-da-guardare')) === 0, await guardare(f));
    await vai(F, emesso(ALFA1), '#sal-manda');
    registro.controlla('i lavori: la voce con 12 e 13', (await guardare(f)) === UNA, await guardare(f));
    salDi(BETA1).NumeroSal = 4;
    await vai(F, emesso(BETA1), '#sal-manda');
    registro.controlla('noleggio con numeri suoi diversi: la voce con 3 e 4', (await guardare(f)) === '▲ Da guardare: al controllo era il SAL n. 3, adesso è il SAL n. 4', await guardare(f));
    salDi(BETA1).NumeroSal = 3;

    // --- 6 Uguali e mancanti ---------------------------------------------------------------------------
    registro.titolo('6 Numeri uguali o mancanti: niente');
    const casi = [['uguali', 13, 13], ['manca il numero del conteggio', null, 13], ['manca il numero dell\'emesso', 12, null]];
    for (const [nome, nel, sulSal] of casi) {
      conteggio(CHIAVE_EMESSO).NumeroSal = nel;
      salDi(ALFA1).NumeroSal = sulSal;
      await vai(F, emesso(ALFA1), '#sal-manda');
      registro.controlla(`${nome}, scheda emessa: niente`, (await conta(f, '#sal-da-guardare')) === 0, await guardare(f));
      await vai(F, scheda(CHIAVE_EMESSO), '#sal-manda-subito');
      registro.controlla(`${nome}, passo 4: niente`, (await conta(f, '#sal-da-guardare')) === 0, await guardare(f));
    }
    conteggio(CHIAVE_EMESSO).NumeroSal = 12;
    salDi(ALFA1).NumeroSal = 13;

    // --- 7 Non agganciato e non letto ------------------------------------------------------------------
    registro.titolo('7 Conteggio non agganciato o non letto: niente voce');
    salDi(ALFA1).ChiaveConteggio = '';
    await vai(F, emesso(ALFA1), '#sal-manda');
    registro.controlla('non agganciato: niente, il pulsante c\'è', (await conta(f, '#sal-da-guardare')) === 0 && (await conta(f, '#sal-manda')) === 1, await guardare(f));
    salDi(ALFA1).ChiaveConteggio = CHIAVE_EMESSO;
    schedaRotta = true;
    await vai(F, emesso(ALFA1), '#sal-manda');
    registro.controlla('non letto: solo «Non leggo cosa c\'è da guardare»', (await conta(f, '#sal-dg-non-letto')) === 1 && (await conta(f, '#sal-da-guardare')) === 0, await testo(f, '#sal-invio'));
    schedaRotta = false;

    // --- 8 Già inviato ---------------------------------------------------------------------------------
    registro.titolo('8 Già inviato: la voce torna con «Invia di nuovo»');
    await vai(F, emesso(ALFA2), '#sal-manda');
    registro.controlla('a riposo niente', (await conta(f, '#sal-da-guardare')) === 0, await guardare(f));
    await f.click('#sal-manda');
    await f.waitForSelector('#sal-anteprima', { timeout: 5000 });
    registro.controlla('nell\'anteprima di «Invia di nuovo» la voce c\'è', (await guardare(f)) === UNA, await guardare(f));

    // --- 9 L'invio non è bloccato ----------------------------------------------------------------------
    registro.titolo('9 «Invia al fornitore» coi numeri diversi parte lo stesso');
    await vai(F, scheda(CHIAVE_EMESSO), '#sal-manda-subito');
    await f.click('#sal-manda-subito');
    await f.waitForSelector('#sal-invio-annullabile', { timeout: 10000 });
    registro.controlla('durante «Annulla» la voce resta', (await guardare(f)) === UNA, await guardare(f));
    await f.waitForSelector('#sal-invio-stato[data-invio="aperta"]', { timeout: 20000 }).catch(() => {});
    await f.waitForTimeout(500);
    registro.controlla('richiesta scritta, e la voce sparisce', d.RichiesteGiroSalProva.filter(x => x.Tipo === 'InviaSal').length === 1 && (await conta(f, '#sal-da-guardare')) === 0, `${d.RichiesteGiroSalProva.length} | ${await testo(f, '#sal-invio')}`);
    d.RichiesteGiroSalProva.length = 0;

    // --- 10 Larghezze ----------------------------------------------------------------------------------
    registro.titolo('10 A 1366 e a 390: niente di lato');
    const P = await dispositivo('P390', TELEFONO);
    for (const [t, larghezza] of [[F, 1366], [P, 390]]) {
      for (const [hash, sel, nome] of [[scheda(CHIAVE_EMESSO), '#sal-manda-subito', 'Passo4'], [emesso(ALFA1), '#sal-manda', 'SchedaEmesso']]) {
        await vai(t, hash, sel);
        const largo = await t.pagina.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        registro.controlla(`${larghezza} ${nome}: la voce c'è e niente di lato`, (await guardare(t.pagina)) === UNA && !largo, `${await guardare(t.pagina)} | ${largo}`);
        if (larghezza === 390) await tavola(t.pagina, nome, 390);
      }
    }

    // --- 11 «n.» e il numero ---------------------------------------------------------------------------
    registro.titolo('11 «n.» e il numero insieme');
    // Ogni «n. N» a video: dove comincia «n.» e dove finisce il numero, anche quando stanno in nodi diversi.
    const separati = p => p.evaluate(() => {
      const nodi = [];
      const giro = document.createTreeWalker(document.querySelector('#vista'), NodeFilter.SHOW_TEXT);
      while (giro.nextNode()) if (giro.currentNode.parentElement.getClientRects().length) nodi.push(giro.currentNode);
      let visti = 0;
      const rotti = [];
      for (const n of nodi) {
        for (const m of n.data.matchAll(/n\.\s\d+/g)) {
          const r = document.createRange();
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          visti += 1;
          if (new Set([...r.getClientRects()].map(q => Math.round(q.top))).size > 1) rotti.push(n.data.trim().slice(0, 60));
        }
      }
      return { visti, rotti };
    });
    for (const larghezza of [390, 375, 360]) {
      await P.pagina.setViewportSize({ width: larghezza, height: 844 });
      const rotti = [];
      let visti = 0;
      for (const [hash, sel] of [[scheda(CHIAVE_EMESSO), '#sal-manda-subito'], [emesso(ALFA1), '#sal-manda'], ['#/sal', '#sal-da-fare'], ['#/sal/storico', '.sal-voce'], ['#/sal/emessi', '.sal-voce']]) {
        await vai(P, hash, sel);
        const x = await separati(P.pagina);
        visti += x.visti;
        rotti.push(...x.rotti.map(t => `${hash.slice(0, 14)}: ${t}`));
      }
      registro.controlla(`${larghezza}: nessun numero del SAL va a capo da solo`, visti >= 8 && rotti.length === 0, `${visti} visti · ${rotti.join(' ‖ ')}`);
    }

    // --- Console ---------------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), ['status of 502 (Bad Gateway)']);
    for (const x of tutti) await x.contesto.close();
  },
};
