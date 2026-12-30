// Tavole di «Arrivato» senza prestazioni e del numero che apre la bolla, per il Designer:
//   arrivato    l'elenco di MNG
//   bolla       dove porta il numero (da PC e al telefono), con tutte le righe
//   fornitori   «Per fornitore», coi blocchi e le bolle aperti
//   vuoto       un cantiere con un solo trasporto
//   avviso      le bolle che non si leggono (solo «Dopo»: prima «Arrivato» non le leggeva)
// A 1536 e a 390, in chiaro e in scuro. NON è un collaudo. Si usa a mano:
//   DESTINAZIONE=<cartella> QUANDO=Prima|Dopo node collaudi/schermate-arrivato-materiali.js
// Per le tavole «Prima» si copia questo file col suo banco in una copia di origin/main.
// DATI INVENTATI (banco-arrivato.js).
const fs = require('fs');
const path = require('path');
const aiuto = require('./aiuto');
const { creaBanco, PC, TELEFONO } = require('./banco-arrivato');

const { DESTINAZIONE, QUANDO = 'Dopo' } = process.env;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const due = n => String(n).padStart(2, '0');
const g = new Date();
const ORA = `${g.getFullYear()}${due(g.getMonth() + 1)}${due(g.getDate())}${due(g.getHours())}${due(g.getMinutes())}`;

async function principale() {
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const browser = await aiuto.apriBrowser();
  const statico = await aiuto.avviaStatico();
  const flow = await aiuto.avviaFlow();
  try {
    const banco = await creaBanco({ browser, indirizzo: statico.indirizzo, flow, aiuto });
    for (const [largo, opzioni] of [[1536, PC], [390, TELEFONO]]) {
      for (const tema of ['chiaro', 'scuro']) {
        const t = await banco.dispositivo(`${largo}${tema}`, opzioni, tema);
        const p = t.pagina;
        const scatta = async nome => {
          await p.waitForTimeout(400);
          // Dalla cima: la bolla in evidenza fa scorrere la pagina, e la testata resterebbe a metà.
          await p.evaluate(() => window.scrollTo(0, 0));
          await p.waitForTimeout(150);
          const file = `AppArrivato${nome}${QUANDO}${largo}${tema === 'scuro' ? 'Scuro' : 'Chiaro'}${ORA}Claude.png`;
          await p.screenshot({ path: path.join(DESTINAZIONE, file), fullPage: true });
          console.log(file);
        };
        await banco.vai(t, '#/magazzino/MNG/arrivato', '[data-carico]');
        await scatta('Elenco');
        await banco.vai(t, '#/magazzino/MNG/bolle?bolla=501', '.mg-bolla-dentro .mg-sottoriga');
        await scatta('Bolla');
        await banco.vai(t, '#/magazzino/MNG/fornitori', largo === 390 ? '.mg-pf-blocco' : '.mg-pf-pc');
        // Da PC si apre una riga sola: la prima.
        if (largo === 390) await p.evaluate(() => document.querySelectorAll('.mg-pf-blocco, .mg-pf-bolle').forEach(d => { d.open = true; }));
        else await p.click('tr.mg-tr-fornitore > td:nth-child(2)');
        await scatta('Fornitori');
        await banco.vai(t, '#/magazzino/SNZ2.2/arrivato', '.mg-vuoto, [data-carico]');
        await scatta('SoloTrasporti');
        if (QUANDO === 'Dopo') {
          banco.stato.bolle = 'guaste';
          await banco.vai(t, '#/magazzino/MNG/arrivato', '#mg-bolle-non-lette');
          await scatta('BolleNonLette');
          banco.stato.bolle = '';
        }
        await t.contesto.close();
      }
    }
  } finally {
    await browser.close();
    await statico.chiudi();
    await flow.chiudi();
  }
}

principale().then(() => process.exit(0), errore => { console.error(errore); process.exit(1); });
