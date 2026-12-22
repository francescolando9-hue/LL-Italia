// Tavole del Giro fatture da PC, per il Designer (PARTE=b1 o b2 per una parte sola):
//   PdfUnaPagina / PdfSeiPagine   B1, la fattura piena nel pannello di destra, una pagina e sei pagine
//   DubbiDaGuardareAMano          B2, la 109/2026 (Eccezioni): dubbi e codifica in sola lettura
//   DubbiPropostaDaConfermare     B2, la 101/2026: proposta del giro e un dubbio
//   StrisciaElencoChiuso          n. 75 (PARTE=c), sei pagine, elenco chiuso dopo aver aperto una fattura, a 1536 e 1366
//   StrisciaElencoRiaperto        n. 75, sei pagine, elenco riaperto dalla striscia, a 1536 in chiaro
// a 1536 e a 1920 (n. 75: 1536 e 1366), in chiaro e in scuro, a viewport. Nel registro la larghezza misurata della fattura. Banco come il collaudo 107, DATI INVENTATI.
//
// NON è un collaudo (il nome non comincia con due cifre). Si usa a mano:
//   DESTINAZIONE=<cartella> ORA=<AAAAMMGGhhmm> node collaudi/schermate-0780-giro-fatture.js
// Nome delle PNG: AppGiroFatture[Caso][larghezza][Chiaro|Scuro][AAAAMMGGhhmm]Claude.png.
// Controlla anche, per ogni tavola, che la cornice porti `#navpanes=0&view=FitH` e misuri almeno 360 px (n. 75).
const fs = require('fs');
const path = require('path');
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const PORTA = aiuto.PORTA_APP + 66;
const ALTEZZE = { 1366: 768, 1536: 864, 1920: 1080 };
const due = n => String(n).padStart(2, '0');
const ORA = process.env.ORA || (() => { const g = new Date(); return `${g.getFullYear()}${due(g.getMonth() + 1)}${due(g.getDate())}${due(g.getHours())}${due(g.getMinutes())}`; })();
const attesa = ms => new Promise(r => setTimeout(r, ms));

async function principale() {
  // Il visore PDF non disegna nella «headless shell» di Playwright (cornice bianca): per le tavole si usa il Chromium
  // completo nel nuovo headless (canale «chromium»; CANALE=chrome o msedge per i browser installati).
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: process.env.CANALE || 'chromium' });
  const registro = aiuto.creaRegistro('Tavole Giro fatture, fattura piena');
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const CASI = [
    { parte: 'b1', pagine: 1, nome: 'PdfUnaPagina' }, { parte: 'b1', pagine: 6, nome: 'PdfSeiPagine' },
    // B2: proposta e dubbi. 109/2026 «Da guardare a mano» (sola lettura), 101/2026 proposta da confermare.
    { parte: 'b2', pagine: 1, nome: 'DubbiDaGuardareAMano', numero: '109/2026' }, { parte: 'b2', pagine: 1, nome: 'DubbiPropostaDaConfermare', numero: '101/2026' },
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
  await browser.close();
  console.log(registro.falliti ? `\n${registro.falliti} controlli falliti.` : '\nTutto a posto.');
  process.exit(registro.falliti ? 1 : 0);
}

principale().catch(err => { console.error('FALLITO:', err); process.exit(1); });
