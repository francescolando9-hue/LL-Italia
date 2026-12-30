// Tavole del Giro fatture con le colonne regolabili, e prova sul visore VERO dei PDF. NON è un collaudo (il nome non
// comincia con due cifre). Gira sul Chrome installato, che il visore dei PDF ce l'ha; il Chromium dei collaudi no.
//   NODE_PATH=…/collaudi/node_modules DESTINAZIONE=<cartella> ORA=<AAAAMMGGhhmm> QUANDO=Prima|Dopo|Visore node collaudi/tavole-larghezze.js
// «Prima» si lancia da una copia del commit di partenza. DATI INVENTATI (banco del giro).
const fs = require('fs');
const path = require('path');
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const { DESTINAZIONE, ORA, QUANDO = 'Dopo' } = process.env;
if (!DESTINAZIONE || !ORA) { console.error('Mancano DESTINAZIONE e ORA.'); process.exit(1); }
const PORTA = aiuto.PORTA_APP + 88; // +88 app, +89 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));

async function principale() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-first-run'] });
  const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0, copiaPagine: 2 });
  const registro = aiuto.creaRegistro(`Giro fatture, ${QUANDO}`);
  try {
    const contesto = await browser.newContext({ viewport: { width: 1920, height: 1000 }, serviceWorkers: 'block', locale: 'it-IT' });
    const p = await contesto.newPage();
    await p.goto(`${banco.app.indirizzo}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
    await p.waitForURL(/index\.html/, { timeout: 20000 });
    await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
    await p.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`);
    await p.waitForSelector('.gf-pdf-cornice', { timeout: 20000 });
    await attesa(2500);
    const misure = () => p.evaluate(() => {
      const w = s => { const x = document.querySelector(s); return x ? Math.round(x.getBoundingClientRect().width) : 0; };
      return { barra: w('.barra-moduli'), elenco: w('.gf-colonna[data-colonna="elenco"]'), scheda: w('.gf-colonna[data-colonna="scheda"]'), fattura: w('.gf-colonna[data-colonna="pdf"]'), presa: document.documentElement.classList.contains('sf-trascina') };
    });
    const centro = s => p.$eval(s, x => { const r = x.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const foto = async nome => { await p.mouse.move(700, 30); await attesa(900); await p.screenshot({ path: path.join(DESTINAZIONE, `AppGiroColonne${nome}${ORA}Claude.png`) }); registro.dice(nome, await misure()); };

    if (QUANDO === 'Visore') {
      registro.dice('browser', browser.version());
      registro.dice('visore dei PDF', await p.evaluate(() => navigator.pdfViewerEnabled));
      registro.dice('cornici', p.frames().map(f => f.url().slice(0, 60)));
      for (const nome of ['scheda', 'elenco']) {
        const S = `.gf-colonne > .sf-maniglia[data-colonna="${nome}"]`;
        const pdf = await p.$eval('.gf-pdf-cornice', x => { const r = x.getBoundingClientRect(); return { sx: r.left, dx: r.right }; });
        const m0 = await misure();
        const massimo = Number(await p.getAttribute(S, 'aria-valuemax'));
        const b = await centro(S);
        await p.mouse.move(b.x, b.y);
        await p.mouse.down();
        // Un salto solo, da un punto all'altro: il puntatore finisce sul PDF prima che la colonna lo raggiunga.
        await p.mouse.move(pdf.sx + 150, b.y, { steps: 1 });
        await attesa(200);
        const m1 = await misure();
        registro.controlla(`${nome}: avanti sul PDF, la colonna segue`, Math.abs(m1[nome] - Math.min(massimo, m0[nome] + pdf.sx + 150 - b.x)) <= 2 && m1.presa, `${JSON.stringify(m0)} → ${JSON.stringify(m1)}`);
        await p.mouse.move(b.x - 30, b.y, { steps: 8 });
        await attesa(200);
        const m2 = await misure();
        registro.controlla(`${nome}: indietro dal PDF, la colonna segue`, Math.abs(m2[nome] - m0[nome] + 30) <= 2 && m2.presa, JSON.stringify(m2));
        await p.mouse.move(pdf.sx + 200, b.y, { steps: 1 });
        await p.mouse.up();
        await attesa(200);
        const m3 = await misure();
        await p.mouse.move(pdf.sx + 60, b.y + 80, { steps: 5 });
        await attesa(200);
        const m4 = await misure();
        registro.controlla(`${nome}: lasciata sul PDF, si stacca e non segue più`, !m3.presa && !m4.presa && m4[nome] === m3[nome] && m3[nome] > m0[nome] + 60, `${JSON.stringify(m3)} → ${JSON.stringify(m4)}`);
        // Dal PDF il puntatore torna ai comandi della pagina.
        await p.mouse.dblclick((await centro(S)).x, b.y);
        await attesa(300);
        registro.controlla(`${nome}: doppio clic, torna com'era`, (await misure())[nome] === m0[nome], JSON.stringify(await misure()));
      }
      await foto('ProvaVisoreVero1920Chiaro');
    } else {
      for (const tema of ['chiaro', 'scuro']) {
        const T = tema === 'chiaro' ? 'Chiaro' : 'Scuro';
        await p.evaluate(x => window.temaApp.imposta(x), tema);
        for (const [w, h] of [[1280, 900], [1440, 900], [1600, 900], [1920, 1000]]) {
          await p.setViewportSize({ width: w, height: h });
          await attesa(400);
          await foto(`${QUANDO}${w}${T}`);
          if (QUANDO !== 'Dopo') continue;
          const S = '.gf-colonne > .sf-maniglia[data-colonna="scheda"]';
          const E = '.gf-colonne > .sf-maniglia[data-colonna="elenco"]';
          // Regolate a mano: elenco aperto e più largo, scheda più stretta.
          await aiuto.riapriElenco(p);
          await attesa(300);
          for (const [s, dx] of [[E, 90], [S, -80]]) { const b = await centro(s); await p.mouse.move(b.x, b.y); await p.mouse.down(); await p.mouse.move(b.x + dx, b.y, { steps: 6 }); await p.mouse.up(); await attesa(150); }
          await foto(`DopoRegolate${w}${T}`);
          for (const s of [S, E]) { const b = await centro(s); await p.mouse.dblclick(b.x, b.y); await attesa(150); }
          await p.click('.gf-riga.gf-scelta').catch(() => {});
          await attesa(300);
        }
      }
    }
  } finally {
    await browser.close().catch(() => {});
    await banco.chiudi();
  }
}
principale().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
