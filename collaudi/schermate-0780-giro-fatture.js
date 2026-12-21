// Tavole del Giro fatture da PC con la fattura piena nel pannello di destra (0.78.0, parte B1), per il Designer:
//   UnaPagina   la scheda della 101/2026 con una fattura di prova di una pagina
//   SeiPagine   la stessa scheda con una fattura di prova di sei pagine
// a 1536 e a 1920, in chiaro e in scuro, a viewport. Banco come il collaudo 107, DATI INVENTATI.
//
// NON è un collaudo (il nome non comincia con due cifre). Si usa a mano:
//   DESTINAZIONE=<cartella> ORA=<AAAAMMGGhhmm> node collaudi/schermate-0780-giro-fatture.js
// Nome delle PNG: AppGiroFatturePdf[UnaPagina|SeiPagine][larghezza][Chiaro|Scuro][AAAAMMGGhhmm]Claude.png.
// Controlla anche, per ogni tavola, che la cornice porti `#navpanes=0&view=FitH` e misuri almeno 360 px (n. 75).
const fs = require('fs');
const path = require('path');
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const PORTA = aiuto.PORTA_APP + 66;
const ALTEZZE = { 1536: 864, 1920: 1080 };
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
  for (const [pagine, nome] of [[1, 'UnaPagina'], [6, 'SeiPagine']]) {
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0, copiaPagine: pagine });
    try {
      for (const larghezza of [1536, 1920]) {
        for (const tema of ['chiaro', 'scuro']) {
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
            await p.waitForSelector('.gf-fattura', { timeout: 20000 });
            await p.waitForSelector('.gf-pdf-cornice', { timeout: 15000 });
            await attesa(2500); // il visore del browser disegna le pagine dopo il caricamento
            const c = await p.$eval('.gf-pdf-cornice', x => ({ src: x.getAttribute('src').replace(/^blob:[^#]*/, 'blob:…'), larga: Math.round(x.getBoundingClientRect().width), alta: Math.round(x.getBoundingClientRect().height) }));
            registro.controlla(`${dove}: cornice senza miniature e a tutta larghezza (≥ 360, n. 75)`, c.src.endsWith('#navpanes=0&view=FitH') && c.larga >= 360, JSON.stringify(c));
            const file = path.join(DESTINAZIONE, `AppGiroFatturePdf${nome}${larghezza}${tema === 'scuro' ? 'Scuro' : 'Chiaro'}${ORA}Claude.png`);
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
