// Tavole dei collegamenti del Magazzino (fornitore e ordine), per il Designer: Arrivato, Bolle con una
// bolla aperta, Ordini aperti con un ordine aperto, Per fornitore col blocco di Gamma aperto.
// A 1536 e a 390, in chiaro e in scuro. NON è un collaudo. Si usa a mano:
//   DESTINAZIONE=<cartella> QUANDO=Prima|Dopo node collaudi/schermate-collegamenti-magazzino.js
// Per le tavole «Prima» si copia questo file col suo banco in una copia del codice di prima.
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
const M = '#/magazzino/MNG';
const VISTE = [
  ['Arrivato', `${M}/arrivato`, 'a[data-apre-bolla]'],
  ['Bolle', `${M}/bolle?bolla=501`, '.mg-bolla-dentro .mg-sottoriga + .mg-sottoriga'],
  ['Ordini', `${M}/ordini?ordine=602`, '.mg-legami'],
  ['Fornitori', `${M}/fornitori?fornitore=43`, '.mg-pf-blocco, .mg-pf-pc'],
];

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
        for (const [nome, hash, pronta] of VISTE) {
          await banco.vai(t, hash, pronta);
          // Prima il collegamento non c'era: il blocco si apre a mano, così le due tavole si confrontano.
          if (nome === 'Fornitori') await p.evaluate(() => { const b = document.querySelector('.mg-pf-blocco[data-fornitore^="Gamma"]'); if (b) b.open = true; });
          await p.waitForTimeout(400);
          await p.evaluate(() => window.scrollTo(0, 0));
          await p.waitForTimeout(150);
          const file = `AppCollegamentiMagazzino${nome}${QUANDO}${largo}${tema === 'scuro' ? 'Scuro' : 'Chiaro'}${ORA}Claude.png`;
          await p.screenshot({ path: path.join(DESTINAZIONE, file), fullPage: true });
          console.log(file);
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
