// Le schermate del guasto n. 47 (0.72.2) per il Designer: Bolle, riquadro «Oggi», dopo che una bolla
// di 2 pagine su MAR è stata corretta sul cantiere MNG. Si vedono il «Correggi» aperto (la frase
// «Le 2 pagine vanno insieme sul cantiere nuovo.»), poi le quattro righe di «Oggi» (senza il «n.» del progressivo, dalla 0.72.2) e
// «Già corretta: rimandata su MNG.» sulle due vecchie. A 390 e a 1536 px, in chiaro e in scuro.
// Non è un collaudo (non comincia con un numero): si lancia a mano.
//
//   NODE_PATH=…/collaudi/node_modules COLLAUDI_PORTA=8152 node collaudi/schermate-0722-bolle-correzione.js
//
// Banco come il collaudo 16 e il 113 (flow finto che registra i file). DATI INVENTATI.
const fs = require('fs');
const path = require('path');

process.env.COLLAUDI_PORTA = process.env.COLLAUDI_PORTA || '8152';
const aiuto = require('./aiuto');
const { statoRegistrato } = require('./persona-registrata');

const USCITA = path.join(__dirname, 'materiale', 'schermate0722-bolle-correzione');
const FORME = {
  390: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  1536: { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false },
};
const TEMI = ['chiaro', 'scuro'];
const Maiusc = s => s.charAt(0).toUpperCase() + s.slice(1);
const prodotte = [];
const note = [];

// Pagina intera: la finestra si allunga quanto la pagina (anche la colonna che scorre da PC), poi si rimette.
async function scatta(pagina, nome, larghezza, tema) {
  await pagina.waitForTimeout(400);
  const file = path.join(USCITA, `${nome}${larghezza}${Maiusc(tema)}.png`);
  const finestra = pagina.viewportSize();
  for (let i = 0; i < 4; i += 1) {
    const alta = await pagina.evaluate(() => {
      let extra = 0;
      for (const e of document.querySelectorAll('body *')) {
        const oy = getComputedStyle(e).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && e.clientHeight > 200) extra = Math.max(extra, e.scrollHeight - e.clientHeight);
      }
      return Math.max(document.documentElement.scrollHeight, document.body.scrollHeight, innerHeight + extra);
    });
    if (alta <= pagina.viewportSize().height) break;
    await pagina.setViewportSize({ width: finestra.width, height: alta });
    await pagina.waitForTimeout(300);
  }
  await pagina.screenshot({ path: file, fullPage: true });
  await pagina.setViewportSize(finestra);
  prodotte.push(file);
  console.log('  ', path.basename(file));
}

const testo = (p, sel) => p.$eval(sel, e => e.innerText.replace(/\s+/g, ' ').trim()).catch(() => '');

async function schermate(browser, app, flow, larghezza, tema) {
  flow.stato.risposte = null;
  const t = await aiuto.nuovoTelefono(browser, FORME[larghezza]);
  const { contesto, pagina } = t;
  await contesto.addInitScript(s => { try { localStorage.setItem('llitalia.tema', s); } catch { /* niente */ } }, tema);
  await aiuto.configura(pagina, app.indirizzo, {
    app: { autore: 'Operaio Uno' },
    bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
  });
  await statoRegistrato(pagina, 'Operaio Uno', { moduli: ['bolle', 'magazzino'] });
  await pagina.goto(`${app.indirizzo}/index.html#/bolle`);
  await pagina.waitForSelector('#cantiere');
  // Una bolla di 2 pagine su MAR, inviata.
  await pagina.setInputFiles('#input-galleria', [aiuto.materiale('bolla.jpg')]);
  await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-anteprima').length === 1, 'prima pagina', 60000);
  await pagina.click('#aggiungi-pagina');
  await pagina.setInputFiles('#input-galleria', [aiuto.materiale('bolla2.jpg')]);
  await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-anteprima').length === 2, 'seconda pagina', 60000);
  await pagina.selectOption('#cantiere', 'MAR');
  await pagina.click('#invia');
  await aiuto.attendi(pagina, () => document.querySelector('#bolle-contatori .bolle-chip:nth-child(2) .valore').textContent === '2', 'bolla inviata', 60000);
  await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-rimanda').length === 2, 'due «Correggi»', 20000);
  await pagina.waitForTimeout(1500);
  await scatta(pagina, 'BolleOggiPrima', larghezza, tema);

  // «Correggi» su una pagina: il riquadro aperto, col cantiere nuovo scelto.
  await pagina.click('.bolle-voce:has-text("pag. 2/2") .bolle-rimanda');
  await pagina.waitForSelector('#r-manda');
  await pagina.selectOption('#r-cantiere', 'MNG');
  await aiuto.attendi(pagina, () => !document.querySelector('#r-manda').disabled, 'Manda corretta acceso', 10000);
  note.push(`${larghezza} ${tema}, riquadro «Correggi»: «${await testo(pagina, '#r-spiegazione')}»`);
  await scatta(pagina, 'BolleCorreggi', larghezza, tema);

  // Mandata: quattro righe in «Oggi».
  await pagina.click('#r-manda');
  await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-voce').length === 4, 'quattro righe in Oggi', 20000);
  await pagina.waitForTimeout(3000);
  const righe = await pagina.$$eval('.bolle-voce', e => e.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
  note.push(`${larghezza} ${tema}, righe di «Oggi»: ${righe.join(' | ')}`);
  note.push(`${larghezza} ${tema}, contatori: ${await testo(pagina, '#bolle-contatori')}`);
  await scatta(pagina, 'BolleOggiDopo', larghezza, tema);
  await contesto.close();
}

async function principale() {
  fs.mkdirSync(USCITA, { recursive: true });
  const app = await aiuto.avviaStatico();
  const flow = await aiuto.avviaFlow();
  const browser = await aiuto.apriBrowser();
  try {
    for (const tema of TEMI) {
      for (const larghezza of [390, 1536]) {
        console.log(`Bolle ${larghezza} ${tema}`);
        await schermate(browser, app, flow, larghezza, tema);
      }
    }
  } finally {
    await browser.close();
    await flow.chiudi();
    await app.chiudi();
  }
  console.log('\nNote:');
  for (const n of note) console.log(' -', n);
  console.log(`\n${prodotte.length} file in ${USCITA}`);
}

principale().catch(e => { console.error(e && e.stack ? e.stack : e); process.exit(1); });
