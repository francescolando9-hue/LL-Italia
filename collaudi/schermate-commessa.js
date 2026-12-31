// Schermate della pagina «Commessa», da guardare una per una e per il Designer. NON è un collaudo:
// i conti li prova il 176. Si usa a mano:
//   DESTINAZIONE=<cartella> node collaudi/schermate-commessa.js
// La pagina piena a 360, 390, 1024, 1536 e 1920 in chiaro e in scuro; gli altri casi a 390 e 1536, in chiaro:
//   Vuoto, NonInElenco, ModuloFermo, BolleNonLette, SalNonInviati, DueModuli, SalGirati (chi vede solo i SAL girati a
//   lui), e i due ingressi: IngressoSegnalazioni, IngressoFoto (anche a 360 e 1024). DATI INVENTATI.
const fs = require('fs');
const path = require('path');
const aiuto = require('./aiuto');
const { creaBancoCommessa, pc, telefono } = require('./banco-commessa');

const { DESTINAZIONE } = process.env;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const due = n => String(n).padStart(2, '0');
const g = new Date();
const ORA = `${g.getFullYear()}${due(g.getMonth() + 1)}${due(g.getDate())}${due(g.getHours())}${due(g.getMinutes())}`;
const PAGINA = '#/commessa/SNZ2.2';

async function principale() {
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const browser = await aiuto.apriBrowser();
  const statico = await aiuto.avviaStatico();
  const flow = await aiuto.avviaFlow();
  try {
    const banco = await creaBancoCommessa({ browser, indirizzo: statico.indirizzo, flow, aiuto });
    const scatta = async (t, nome) => {
      const f = `AppCommessa${nome}${ORA}Claude.png`;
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
          for (const [nome, hash, sel, guasti] of [['Vuoto', '#/commessa/TN1', '.pu-riquadro', []], ['NonInElenco', '#/commessa/XYZ', '[data-caso]', []], ['ModuloFermo', PAGINA, '.pu-errore', ['stato-fatture']], ['BolleNonLette', PAGINA, '.pu-errore', ['magazzino/bolle']], ['SalNonInviati', PAGINA, '.pu-riga', []]]) {
            banco.stato.guasti = guasti;
            banco.stato.nonInviati = nome === 'SalNonInviati';
            await banco.vai(t, hash, sel);
            await scatta(t, `${nome}${forma}Chiaro`);
            Object.assign(banco.stato, { guasti: [], nonInviati: false });
          }
          for (const [persona, nome] of [['due', 'DueModuli'], ['girati', 'SalGirati']]) {
            const solo = await banco.dispositivo(persona, opzioni);
            await banco.vai(solo, PAGINA, '.pu-riga');
            await scatta(solo, `${nome}${forma}Chiaro`);
            await solo.contesto.close();
          }
        }
        await t.contesto.close();
      }
      if (larghezza === 1920) continue;
      const d = await banco.dispositivo('due', larghezza < 1000 ? telefono(larghezza) : pc(larghezza));
      for (const [nome, hash, sel] of [['IngressoSegnalazioni', '#/segnalazioni', '.segn-tocca-cantiere h3'], ['IngressoFoto', '#/foto/ultime?c=SNZ2.2', '.segn-foto-riga']]) {
        await banco.vai(d, hash, sel);
        await scatta(d, `${nome}${forma}Chiaro`);
      }
      await d.contesto.close();
    }
  } finally {
    await browser.close();
    await flow.chiudi();
    await statico.chiudi();
  }
}
principale().catch(e => { console.error('FALLITO:', e.stack || e.message); process.exit(1); });
