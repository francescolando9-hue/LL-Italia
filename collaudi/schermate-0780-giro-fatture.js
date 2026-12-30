// Tavole del Giro fatture, per il Designer (PARTE=b1, b2, c o d per una parte sola):
//   PdfUnaPagina / PdfSeiPagine   B1, la fattura piena nel pannello di destra, una pagina e sei pagine
//   DubbiDaGuardareAMano          B2, la 109/2026 (Eccezioni): dubbi e codifica in sola lettura
//   DubbiPropostaDaConfermare     B2, la 122/2026: proposta del giro e un dubbio
//   StrisciaElencoChiuso          n. 75 (PARTE=c), sei pagine, elenco chiuso dopo aver aperto una fattura, a 1536 e 1366
//   StrisciaElencoRiaperto        n. 75, sei pagine, elenco riaperto dalla striscia, a 1536 in chiaro
//   PARTE=d, codifica e autorizzazione separate, si autorizza subito (23/12/2026), a 1536 chiaro e scuro, a 1366 e al telefono:
//     Apertura, BloccoCodifiche, DopoBloccoCodifiche, AppenaCodificataAperta, AutorizzataCodificaFerma,
//     AutorizzazioneDecaduta, AutorizzazioneNonPartita,
//     GiaCodificataAperta (la 117/2026, con una riga a zero senza codifica), GiaCodificataColDubbio (la 151/2026),
//     CodificaNonArrivata (la 109/2026), ChiusuraDelGiro, Telefono, e a 1366 chiaro AvvisiDelBlocco
//     (i rifiuti del database in un blocco di codifiche, tre motivi, con una codifica cambiata e le autorizzazioni ferme)
// a 1536 e a 1920 (n. 75: 1536 e 1366), in chiaro e in scuro, a viewport. Nel registro la larghezza misurata della fattura. Banco come il collaudo 107, DATI INVENTATI.
//
// NON è un collaudo (il nome non comincia con due cifre). Si usa a mano:
//   DESTINAZIONE=<cartella> ORA=<AAAAMMGGhhmm> node collaudi/schermate-0780-giro-fatture.js
// SOLO=<nomi separati da virgola, es. AppenaCodificataAperta1366Chiaro> scrive solo quelle tavole (PARTE=d).
// Nome delle PNG: AppGiroFatture[Caso][larghezza][Chiaro|Scuro][AAAAMMGGhhmm]Claude.png.
// Controlla anche, per ogni tavola, che la cornice porti `#navpanes=0&view=FitH` e misuri almeno 360 px (n. 75).
const fs = require('fs');
const path = require('path');
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');
const { scegliFiltro } = require('./pagina-giro-fatture');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const PORTA = aiuto.PORTA_APP + 66;
const ALTEZZE = { 1366: 768, 1536: 864, 1920: 1080 };
const due = n => String(n).padStart(2, '0');
const ORA = process.env.ORA || (() => { const g = new Date(); return `${g.getFullYear()}${due(g.getMonth() + 1)}${due(g.getDate())}${due(g.getHours())}${due(g.getMinutes())}`; })();
const SOLO = (process.env.SOLO || '').split(',').filter(Boolean);
const attesa = ms => new Promise(r => setTimeout(r, ms));

// La 0.73.0: un banco nuovo per ogni larghezza e tema, perché la conferma in blocco cambia i dati.
async function tavole0730(browser, registro) {
  for (const { larghezza, tema } of [{ larghezza: 1536, tema: 'chiaro' }, { larghezza: 1536, tema: 'scuro' }, { larghezza: 1366, tema: 'chiaro' }]) {
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    try {
      const apriApp = async (opzioni, tipo) => {
        const t = await aiuto.nuovoTelefono(browser, opzioni);
        await t.pagina.goto(`${banco.app.indirizzo}/banco?persona=${encodeURIComponent('Mario Rossi')}${tipo}`);
        await t.pagina.waitForURL(/index\.html/, { timeout: 20000 });
        await t.pagina.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
        await t.pagina.evaluate(x => window.temaApp.imposta(x), tema);
        await t.pagina.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`);
        await t.pagina.reload();
        return t;
      };
      const scatta = async (t, nome, largo, attesi = []) => {
        await t.pagina.mouse.move(0, 0);
        await attesa(300);
        const visto = await t.pagina.$eval('#vista', x => x.innerText.replace(/\s+/g, ' '));
        const senza = attesi.filter(x => !visto.includes(x));
        registro.controlla(`${nome} a ${largo}, ${tema}: a video ${attesi.map(x => `«${x}»`).join(', ')}`, senza.length === 0, senza.join(' | '));
        if (SOLO.length && !SOLO.includes(`${nome}${largo}${tema === 'scuro' ? 'Scuro' : 'Chiaro'}`)) return;
        const file = path.join(DESTINAZIONE, `AppGiroFatture${nome}${largo}${tema === 'scuro' ? 'Scuro' : 'Chiaro'}${ORA}Claude.png`);
        await t.pagina.screenshot({ path: file, fullPage: false });
        registro.controlla(`${nome} a ${largo}, ${tema}: tavola scritta`, fs.existsSync(file) && fs.statSync(file).size > 5000, path.basename(file));
      };
      const t = await apriApp({ viewport: { width: larghezza, height: ALTEZZE[larghezza] }, isMobile: false, hasTouch: false }, '&tipo=pc');
      const p = t.pagina;
      p.on('response', x => { if (x.status() === 404) registro.dice('404', x.url().replace(/^https?:\/\/[^/]+/, '')); });
      const apri = async numero => {
        const k = banco.archivioGiro.stato.coda.find(c => c.Numero === numero).Chiave;
        await aiuto.riapriElenco(p);
        await p.click(`.gf-riga[data-chiave="${k.replace(/"/g, '\\"')}"]`);
        await p.waitForFunction(kk => document.querySelector('.gf-fattura')?.dataset.chiave === kk, k, { timeout: 10000 });
        await p.waitForSelector('.gf-pdf-cornice, [data-colonna="pdf"] .gf-vuoto:not([aria-busy])', { timeout: 15000 });
        await attesa(1500);
      };
      await p.waitForSelector('.gf-fattura', { timeout: 20000 });
      await attesa(2500);
      await scatta(t, 'Apertura', larghezza, ['Da codificare 38', 'Da autorizzare 17', 'Codifica proposta · 25']);
      await p.click('.gf-blocco-gruppo[data-gruppo="proposta"]');
      await p.waitForSelector('#gf-conferma-blocco');
      await scatta(t, 'BloccoCodifiche', larghezza, ['Conferma 25 codifiche']);
      await p.click('#gf-conferma-blocco');
      await p.waitForFunction(() => document.querySelector('[data-numero="da-autorizzare"] strong')?.textContent === '38', null, { timeout: 15000 });
      for (let i = 0; i < 40 && new Set(banco.archivioGiro.stato.decisioni.map(x => x.Chiave)).size < 25; i += 1) await attesa(250);
      await attesa(2500);
      await scatta(t, 'DopoBloccoCodifiche', larghezza, ['Da codificare 13', 'Da autorizzare 38', 'Autorizzate 9', 'Pronte da autorizzare · 35']);
      await apri('102/2026');
      await scatta(t, 'AppenaCodificataAperta', larghezza, ['In registrazione: il giro la scrive al prossimo passaggio.']);
      await apri('117/2026');
      await scatta(t, 'GiaCodificataAperta', larghezza, ['Già registrata in Matrix: qui scegli solo se autorizzarla.']);
      await apri('151/2026');
      await scatta(t, 'GiaCodificataColDubbio', larghezza, ['Codifica dal consuntivo storico senza lavorazione.']);
      await apri('109/2026');
      await scatta(t, 'CodificaNonArrivata', larghezza, ['La codifica non è ancora arrivata dal giro']);
      await p.click('#gf-chiudi');
      await p.waitForSelector('#gf-conferma-chiudi');
      await scatta(t, 'ChiusuraDelGiro', larghezza, ['Restano 13 da codificare e 38 da autorizzare.']);
      await p.click('#gf-annulla-pannello');
      // Autorizzata da una persona: la codifica è ferma. Poi il giro la rifiuta: l'autorizzazione non vale più.
      await scegliFiltro(p, '#gf-filtro', 'tutte');
      await apri('102/2026');
      await p.keyboard.press('a');
      await p.waitForSelector('.gf-fatto');
      await apri('102/2026');
      await p.waitForSelector('#gf-autorizzata-ferma');
      await scatta(t, 'AutorizzataCodificaFerma', larghezza, ['Per correggere la codifica, la fattura va prima rinviata o non autorizzata.']);
      const k102 = banco.archivioGiro.stato.coda.find(c => c.Numero === '102/2026').Chiave;
      for (const d of banco.archivioGiro.stato.decisioni.filter(x => x.Chiave === k102)) Object.assign(d, d.Tipo === 'Codifica' ? { Recepimento: 'Rifiutata', MotivoRifiuto: 'Commessa chiusa per questa società' } : { Recepimento: 'Registrata' });
      await p.reload();
      await p.waitForSelector('.gf-fattura', { timeout: 20000 });
      await apri('102/2026');
      await scatta(t, 'AutorizzazioneDecaduta', larghezza, ['L\'autorizzazione non vale più: codifica di nuovo, poi autorizza.', 'Non registrata']);
      // La codifica non passa (rete): l'autorizzazione in blocco che la seguiva non parte per lei.
      await p.keyboard.press('c');
      await p.waitForSelector('.gf-fatto');
      let ferma = true;
      await t.contesto.route(u => u.pathname.endsWith('/giro-fatture'), async r => {
        if (ferma && /"azione":"decidi"/.test(r.request().postData() || '')) { ferma = false; await attesa(1200); await r.abort(); } else await r.continue();
      });
      await aiuto.riapriElenco(p);
      await p.click('.gf-blocco-gruppo[data-gruppo="pronte"]');
      await p.waitForSelector('#gf-conferma-blocco');
      await p.click('#gf-conferma-blocco');
      await p.waitForSelector('.gf-avviso .gf-riprova', { timeout: 10000 });
      await attesa(1500);
      await scatta(t, 'AutorizzazioneNonPartita', larghezza, ['L\'autorizzazione non è partita: va ridata dopo la codifica.']);
      registro.controllaConsole(t.errori.filter(x => !/ERR_FAILED/.test(String(x && x.testo ? x.testo : x))));
      await t.contesto.close();
      if (larghezza === 1366) await avvisiDelBlocco(browser, registro, scatta);
      if (larghezza === 1536) {
        const m = await apriApp({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, '');
        await m.pagina.waitForSelector('.gf-tel-numeri', { timeout: 20000 });
        await scatta(m, 'Telefono', 390, ['Da autorizzare 3']);
        registro.controllaConsole(m.errori);
        await m.contesto.close();
      }
    } finally { await banco.chiudi(); }
  }
}

// Il caso più pieno degli avvisi di un blocco: quattro codifiche rifiutate dal database per tre motivi (due occupate, una già
// autorizzata da un altro, una con la commessa tolta dall'elenco), una cambiata, e le autorizzazioni in coda ferme. Poi lo stesso riquadro dopo un «Riprova» riuscito sulle due occupate.
async function avvisiDelBlocco(browser, registro, scatta) {
  const banco = await creaBanco({ porta: PORTA + 4, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
  try {
    const t = await aiuto.nuovoTelefono(browser, { viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false });
    const p = t.pagina;
    await p.goto(`${banco.app.indirizzo}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
    await p.waitForURL(/index\.html/, { timeout: 20000 });
    await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
    await p.evaluate(() => window.temaApp.imposta('chiaro'));
    await p.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`);
    await p.waitForSelector('.gf-fattura', { timeout: 20000 });
    const archivio = banco.archivioGiro;
    const { stato } = archivio;
    await p.click('.gf-blocco-gruppo[data-gruppo="proposta"]');
    await p.waitForSelector('#gf-conferma-blocco');
    const accese = await p.$$eval('.gf-in-blocco:checked', x => x.map(y => y.value));
    const normali = accese.filter(k => stato.coda.find(c => c.Chiave === k).Blocco !== 'AAutomatica');
    const [o1, o2, giaAut, senzaCommessa, cambiata] = normali;
    for (const r of stato.righe.filter(x => x.Chiave === cambiata)) r.Commessa = r.Commessa === 'CED' ? 'BOS' : 'CED';
    const scrivi = archivio.scriviDecisioni;
    archivio.scriviDecisioni = async ev => {
      archivio.scriviDecisioni = scrivi;
      archivio.occupate.add(o1).add(o2);
      archivio.transazione([{ IdEvento: '00000000-0000-4000-8000-000000000113', IdGiro: stato.giri[0].IdGiro, Chiave: giaAut, NumeroLinea: 0, Tipo: 'Autorizzazione', Decisione: 'Autorizzata', Persona: 'Altra Persona', IdPersona: 'altra', Dispositivo: 'altro' }]);
      await attesa(2500);
      const r = await scrivi(ev.filter(x => x.Chiave !== senzaCommessa));
      const errore = Object.assign(new Error('ScriviDecisione: commessa non trovata'), { number: 52006, casoDatabase: 'scrittura_rifiutata', scrittura: true });
      return { scritte: r.scritte, errori: [...r.errori, { chiave: senzaCommessa, errore }] };
    };
    await p.click('#gf-conferma-blocco');
    await aiuto.riapriElenco(p);
    await p.click('.gf-blocco-gruppo[data-gruppo="pronte"]');
    await p.waitForSelector('#gf-conferma-blocco');
    await p.click('#gf-conferma-blocco');
    await p.waitForSelector('.gf-avviso', { timeout: 15000 });
    await attesa(3500);
    const misura = await p.evaluate(() => ({ avvisi: document.querySelectorAll('.gf-avviso').length, alti: [...document.querySelectorAll('.gf-avviso')].reduce((n, x) => n + x.getBoundingClientRect().height, 0), scheda: Math.round(document.querySelector('[data-colonna="scheda"]').getBoundingClientRect().height) }));
    registro.dice('AvvisiDelBlocco a 1366', JSON.stringify(misura));
    await scatta(t, 'AvvisiDelBlocco', 1366, ['5 fatture sono rimaste com\'erano', 'La codifica è cambiata. Guardala e ripeti la scelta.', 'La fattura è già autorizzata. Prima va rinviata o non autorizzata.', 'Commessa non presente nell\'elenco', 'Elenco non aggiornato. Riprova tra poco.', 'Le autorizzazioni non sono partite, perché la codifica non è stata salvata.']);
    archivio.occupate.clear();
    await p.click('.gf-rimaste .gf-riprova');
    await p.waitForSelector('.gf-rimaste [data-motivo="codifica_salvata"]', { timeout: 10000 });
    await attesa(1000);
    await scatta(t, 'AvvisiDelBloccoDopoRiprova', 1366, ['3 fatture sono rimaste com\'erano', 'Le autorizzazioni non sono partite, perché la codifica non è stata salvata.', 'Le codifiche ora sono salvate. Le autorizzazioni vanno ridate.']);
    registro.controllaConsole(t.errori);
    await t.contesto.close();
  } finally { await banco.chiudi(); }
}

async function principale() {
  // Il visore PDF non disegna nella «headless shell» di Playwright (cornice bianca): per le tavole si usa il Chromium
  // completo nel nuovo headless (canale «chromium»; CANALE=chrome o msedge per i browser installati).
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: process.env.CANALE || 'chromium' });
  const registro = aiuto.creaRegistro('Tavole Giro fatture, fattura piena');
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const CASI = [
    { parte: 'b1', pagine: 1, nome: 'PdfUnaPagina' }, { parte: 'b1', pagine: 6, nome: 'PdfSeiPagine' },
    // B2: proposta e dubbi. 109/2026 codifica non ancora arrivata (sola lettura), 122/2026 proposta da confermare.
    { parte: 'b2', pagine: 1, nome: 'DubbiDaGuardareAMano', numero: '109/2026' }, { parte: 'b2', pagine: 1, nome: 'DubbiPropostaDaConfermare', numero: '122/2026' },
    // n. 75 (Designer, 21/12/2026 17:23): aperta dall'elenco una fattura con la proposta, l'elenco diventa la striscia.
    { parte: 'c', pagine: 6, nome: 'StrisciaElencoChiuso', blocco: 'ProposteUnivoche', larghezze: [1536, 1366] },
    { parte: 'c', pagine: 6, nome: 'StrisciaElencoRiaperto', blocco: 'ProposteUnivoche', larghezze: [1536], temi: ['chiaro'], riapri: true },
  ].filter(c => !process.env.PARTE || c.parte === process.env.PARTE);
  for (const { pagine, nome, numero, blocco, larghezze = [1536, 1920], temi = ['chiaro', 'scuro'], riapri = false } of CASI) {
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0, copiaPagine: pagine });
    try {
      for (const larghezza of larghezze) {
        for (const tema of temi) {
          const dove = `${nome} a ${larghezza}, ${tema}`;
          const t = await aiuto.nuovoTelefono(browser, { viewport: { width: larghezza, height: ALTEZZE[larghezza] }, isMobile: false, hasTouch: false });
          try {
            const p = t.pagina;
            await p.goto(`${banco.app.indirizzo}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
            await p.waitForURL(/index\.html/, { timeout: 20000 });
            await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
            await p.evaluate(x => window.temaApp.imposta(x), tema);
            await p.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`);
            await p.reload();
            p.on('response', x => { if (x.status() === 404) registro.dice('404', x.url().replace(/^https?:\/\/[^/]+/, '')); });
            await p.waitForSelector('.gf-fattura', { timeout: 20000 });
            if (numero || blocco) {
              const k = banco.archivioGiro.stato.coda.find(c => (numero ? c.Numero === numero : c.Blocco === blocco)).Chiave;
              await aiuto.riapriElenco(p);
              await p.click(`.gf-riga[data-chiave="${k.replace(/"/g, '\\"')}"]`);
              await p.waitForFunction(kk => document.querySelector('.gf-fattura')?.dataset.chiave === kk, k, { timeout: 10000 });
            }
            if (riapri) { await p.click('#gf-striscia'); await attesa(300); }
            const misure = await p.evaluate(() => Object.fromEntries(['elenco', 'scheda', 'pdf'].map(k => [k, Math.round(document.querySelector(`[data-colonna="${k}"]`).getBoundingClientRect().width)])));
            registro.dice(`${dove}: colonne`, `elenco ${misure.elenco}, scheda ${misure.scheda}, fattura ${misure.pdf} px`);
            await p.waitForSelector('.gf-pdf-cornice', { timeout: 15000 });
            await attesa(2500); // il visore del browser disegna le pagine dopo il caricamento
            const c = await p.$eval('.gf-pdf-cornice', x => ({ src: x.getAttribute('src').replace(/^blob:[^#]*/, 'blob:…'), larga: Math.round(x.getBoundingClientRect().width), alta: Math.round(x.getBoundingClientRect().height) }));
            registro.controlla(`${dove}: cornice senza miniature e a tutta larghezza (≥ 360, n. 75)`, c.src.endsWith('#navpanes=0&view=FitH') && c.larga >= 360, JSON.stringify(c));
            const file = path.join(DESTINAZIONE, `AppGiroFatture${nome}${larghezza}${tema === 'scuro' ? 'Scuro' : 'Chiaro'}${ORA}Claude.png`);
            await p.mouse.move(0, 0); // niente riga grigia per il passaggio del puntatore
            await attesa(200);
            await p.screenshot({ path: file, fullPage: false });
            registro.controlla(`${dove}: tavola scritta`, fs.existsSync(file) && fs.statSync(file).size > 5000, path.basename(file));
            registro.controllaConsole(t.errori);
          } finally { await t.contesto.close().catch(() => {}); }
        }
      }
    } finally { await banco.chiudi(); }
  }
  if (!process.env.PARTE || process.env.PARTE === 'd') await tavole0730(browser, registro);
  await browser.close();
  console.log(registro.falliti ? `\n${registro.falliti} controlli falliti.` : '\nTutto a posto.');
  process.exit(registro.falliti ? 1 : 0);
}

principale().catch(err => { console.error('FALLITO:', err); process.exit(1); });
