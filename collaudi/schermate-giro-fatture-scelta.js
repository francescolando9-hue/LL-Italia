// Tavole della scelta per fornitore e scadenza nel Giro fatture, per il Designer (28/12/2026).
//   ElencoSenzaFiltri, UnFornitore, FornitoreEScadenza, PannelloBloccoFiltrato, NessunRisultato, ChiusuraDelGiro,
//   PannelloBloccoSpunteTolte (riquadro aperto su tutte, poi si filtra), ProprioIl (il giorno scelto e basta) e
//   GiaScadute (solo la data con «entro il»: le scadute in testa all'elenco e contate)
// a 1366 e 1536, in chiaro e in scuro, a viewport. Banco come il collaudo 137, DATI INVENTATI (scadenze-finte.js).
//
// NON è un collaudo (il nome non comincia con due cifre). Si usa a mano:
//   DESTINAZIONE=<cartella> ORA=<AAAAMMGGhhmm> node collaudi/schermate-giro-fatture-scelta.js
// Nome delle PNG: AppGiroFattureScelta[Caso][larghezza][Chiaro|Scuro][AAAAMMGGhhmm]Claude.png.
const fs = require('fs');
const path = require('path');
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');
const { FORNITORE, ENTRO, PRONTE_DENTRO, scriviScadenze, chiaviDi } = require('./scadenze-finte');
// La nota di credito di Bianchi e le altre già scadute stanno nel caso tipo (scadenze-finte.js).

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const PORTA = aiuto.PORTA_APP + 72; // +72 app, +73 funzioni
const ALTEZZE = { 1366: 768, 1536: 864 };
const due = n => String(n).padStart(2, '0');
const ORA = process.env.ORA || (() => { const g = new Date(); return `${g.getFullYear()}${due(g.getMonth() + 1)}${due(g.getDate())}${due(g.getHours())}${due(g.getMinutes())}`; })();
const attesa = ms => new Promise(r => setTimeout(r, ms));
const PARTE = 'Bianchi'; // il pezzo del nome che si scrive nel campo

async function principale() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: process.env.CANALE || 'chromium' });
  const registro = aiuto.creaRegistro('Tavole Giro fatture, scelta per fornitore e scadenza');
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  try {
    for (const larghezza of [1366, 1536]) {
      for (const tema of ['chiaro', 'scuro']) {
        const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
        try {
          const stato = banco.archivioGiro.stato;
          scriviScadenze(stato);
          // Una delle tre pronte del caso tipo è già pagata: la sua etichetta si vede anche nel riquadro.
          stato.coda.find(c => c.Chiave === chiaviDi(stato, PRONTE_DENTRO)[0]).StatoFattura = 'Pagata';
          const t = await aiuto.nuovoTelefono(browser, { viewport: { width: larghezza, height: ALTEZZE[larghezza] }, isMobile: false, hasTouch: false });
          const p = t.pagina;
          p.setDefaultTimeout(10000);
          p.on('response', x => { if (x.status() === 404) registro.dice('404', x.url().replace(/^https?:\/\/[^/]+/, '')); });
          await p.goto(`${banco.app.indirizzo}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
          await p.waitForURL(/index\.html/, { timeout: 20000 });
          await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
          await p.evaluate(x => window.temaApp.imposta(x), tema);
          await p.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`);
          await p.reload();
          await p.waitForSelector('.gf-fattura', { timeout: 20000 });
          await attesa(2500);
          const scrivi = async (sel, valore) => { await p.fill(sel, valore); await attesa(900); };
          const scatta = async (nome, attesi = []) => {
            await p.mouse.move(0, 0);
            await p.evaluate(() => document.activeElement && document.activeElement.blur());
            await attesa(1200);
            const visto = await p.$eval('#vista', x => x.innerText.replace(/\s+/g, ' '));
            const senza = attesi.filter(x => !visto.includes(x));
            const nomeTavola = `AppGiroFattureScelta${nome}${larghezza}${tema === 'scuro' ? 'Scuro' : 'Chiaro'}${ORA}Claude.png`;
            const file = path.join(DESTINAZIONE, nomeTavola);
            await p.screenshot({ path: file, fullPage: false });
            registro.controlla(`${nome} a ${larghezza}, ${tema}`, senza.length === 0 && fs.statSync(file).size > 5000, senza.join(' | ') || nomeTavola);
          };
          await scatta('ElencoSenzaFiltri', ['Scade il']);
          await scrivi('#gf-f-fornitore', PARTE);
          await scatta('UnFornitore', [FORNITORE, '9 di 55 fatture', 'Togli i filtri', 'Scaduta il']);
          await scrivi('#gf-f-scadenza', ENTRO);
          await scatta('FornitoreEScadenza', ['6 di 55 fatture', '2 senza scadenza restano fuori', '2 già scadute', 'Scaduta il']);
          await p.selectOption('#gf-f-modo', 'proprio');
          await attesa(900);
          await scatta('ProprioIl', ['3 di 55 fatture', '2 senza scadenza restano fuori']);
          await p.selectOption('#gf-f-modo', 'entro');
          await attesa(900);
          await scrivi('#gf-f-fornitore', '');
          await scatta('GiaScadute', ['già scadute', 'Scaduta il']);
          await scrivi('#gf-f-fornitore', PARTE);
          await aiuto.riapriElenco(p);
          await p.click('.gf-blocco-gruppo[data-gruppo="pronte"]');
          await p.waitForSelector('#gf-conferma-blocco');
          await scatta('PannelloBloccoFiltrato', ['Autorizza 4 fatture', 'spuntate 4 di 4', 'Già pagata', 'Scaduta il', '2 già scadute']);
          await p.click('#gf-annulla-pannello');
          await p.click('#gf-togli-filtri');
          await attesa(900);
          await aiuto.riapriElenco(p);
          await p.click('.gf-blocco-gruppo[data-gruppo="pronte"]');
          await p.waitForSelector('#gf-conferma-blocco');
          await scrivi('#gf-f-fornitore', PARTE);
          await scrivi('#gf-f-scadenza', ENTRO);
          await scatta('PannelloBloccoSpunteTolte', ['spunte tolte']);
          await p.click('#gf-annulla-pannello');
          await scrivi('#gf-f-fornitore', 'nessuno con questo nome');
          await scatta('NessunRisultato', ['Nessuna fattura con questi filtri.', '0 di 55 fatture']);
          await p.click('#gf-togli-filtri');
          await attesa(900);
          await p.click('#gf-chiudi');
          await p.waitForSelector('#gf-conferma-chiudi');
          await scatta('ChiusuraDelGiro', ['chi ha «Da pagare» riceve la notifica']);
          registro.controllaConsole(t.errori);
          await t.contesto.close();
        } finally { await banco.chiudi(); }
      }
    }
  } finally { await browser.close(); }
  console.log(registro.falliti ? `\n${registro.falliti} controlli falliti.` : '\nTutto a posto.');
  process.exit(registro.falliti ? 1 : 0);
}

principale().catch(e => { console.error(e); process.exit(1); });
