// Schermate della pagina «Fornitore», da guardare una per una e per il Designer. NON è un collaudo:
// i conti li prova il 175. Si usa a mano:
//   DESTINAZIONE=<cartella> node collaudi/schermate-fornitore.js
// La pagina piena a 360, 390, 1024, 1536 e 1920 in chiaro e in scuro; gli altri casi a 390 e 1536, in chiaro:
//   Vuoto, UnModulo, NonInAnagrafica, ModuloFermo, FunzioniDiPrima, SalCollegati, TuttiOrdini, TuttiArrivi,
//   StatoFattureFiltrato. DATI INVENTATI.
const fs = require('fs');
const path = require('path');
const aiuto = require('./aiuto');
const { creaBancoFornitore, pc, telefono } = require('./banco-fornitore');

const { DESTINAZIONE } = process.env;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const due = n => String(n).padStart(2, '0');
const g = new Date();
const ORA = `${g.getFullYear()}${due(g.getMonth() + 1)}${due(g.getDate())}${due(g.getHours())}${due(g.getMinutes())}`;
const PAGINA = '#/fornitore/41';

async function principale() {
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const browser = await aiuto.apriBrowser();
  const statico = await aiuto.avviaStatico();
  const flow = await aiuto.avviaFlow();
  try {
    const banco = await creaBancoFornitore({ browser, indirizzo: statico.indirizzo, flow, aiuto });
    const scatta = async (t, nome) => {
      const f = `AppFornitore${nome}${ORA}Claude.png`;
      await t.pagina.screenshot({ path: path.join(DESTINAZIONE, f), fullPage: true });
      console.log(f);
    };
    for (const larghezza of [360, 390, 1024, 1536, 1920]) {
      const forma = larghezza < 1000 ? `Telefono${larghezza}` : `Pc${larghezza}`;
      const opzioni = larghezza < 1000 ? telefono(larghezza, 1900) : pc(larghezza, 1100);
      for (const tema of ['chiaro', 'scuro']) {
        const t = await banco.dispositivo('tutto', opzioni, tema);
        await banco.vai(t, PAGINA, '.pu-riga');
        await scatta(t, `Pagina${forma}${tema === 'scuro' ? 'Scuro' : 'Chiaro'}`);
        if (tema === 'chiaro' && [390, 1536].includes(larghezza)) {
          const casi = [
            ['Vuoto', '#/fornitore/42', '.pu-riquadro', {}], ['NonInAnagrafica', '#/fornitore/999', '[data-caso]', {}],
            ['ModuloFermo', PAGINA, '.pu-errore', { guasti: ['stato-fatture'] }], ['FunzioniDiPrima', PAGINA, '.pu-errore', { prima: true }],
            ['SalCollegati', PAGINA, '.pu-riga', { salCollegati: true }], ['TuttiOrdini', '#/magazzino/tutti/ordini?fornitore=41', '.pu-riga', {}],
            ['TuttiArrivi', '#/magazzino/tutti/arrivato?fornitore=41', '.pu-riga', {}],
            ['StatoFattureFiltrato', '#/stato-fatture?stato=Ancora+da+pagare&idFornitore=41', '.sf-pc-riga, .sf-riga', {}],
          ];
          for (const [nome, hash, sel, cambio] of casi) {
            Object.assign(banco.stato, cambio);
            await banco.vai(t, hash, sel);
            await scatta(t, `${nome}${forma}Chiaro`);
            Object.assign(banco.stato, { guasti: [], prima: false, salCollegati: false });
          }
          const solo = await banco.dispositivo('fatture', opzioni);
          await banco.vai(solo, PAGINA, '.pu-riga');
          await scatta(solo, `UnModulo${forma}Chiaro`);
          await solo.contesto.close();
        }
        await t.contesto.close();
      }
    }
  } finally {
    await browser.close();
    await flow.chiudi();
    await statico.chiudi();
  }
}
principale().catch(e => { console.error('FALLITO:', e.stack || e.message); process.exit(1); });
