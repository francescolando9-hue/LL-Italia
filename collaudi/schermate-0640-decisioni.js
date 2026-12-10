// Schermate delle Decisioni (0.64.0): telefono 390×844, PC 1920×1080 e 1536×864, chiaro
// e scuro. Elenco con cinque righe, scheda con tre opzioni, elenco vuoto, Home
// da PC col riquadro in cima.
//
// NON è un collaudo (il nome non comincia con due cifre). Si usa a mano:
//   DESTINAZIONE=<cartella> COLLAUDI_PORTA=8165 node collaudi/schermate-0640-decisioni.js
//
// Dati: solo INVENTATI, dal banco del collaudo 64 (persone «… Prova»,
// fornitori «di prova»); prima di ogni schermata si controlla che a video ci
// sia solo testo del banco.
const fs = require('fs');
const path = require('path');
const aiuto = require('./aiuto');
const { banco } = require('./64-decisioni');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }

async function main() {
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  let statico = await aiuto.avviaStatico();
  const app = { get indirizzo() { return statico.indirizzo; } };
  const flow = await aiuto.avviaFlow();
  const browser = await aiuto.apriBrowser();
  const b = await banco({ browser, app, flow, aiuto });
  const fatte = [];
  try {
    for (const tema of ['chiaro', 'scuro']) {
      for (const [w, h, mobile] of [[390, 844, true], [1920, 1080, false], [1536, 864, false]]) {
        const dove = mobile ? 'tel' : `pc${w}`;
        const opzioni = { colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile };
        const scatta = async (t, nome) => {
          await t.pagina.waitForTimeout(400);
          const intruso = await t.pagina.evaluate(() => /sharepoint\.com|azurewebsites|@llitalia/i.test(document.body.innerText));
          if (intruso) throw new Error(`${nome}: a video c'è un indirizzo vero`);
          const file = path.join(DESTINAZIONE, `0640-decisioni-${nome}-${dove}-${tema}.png`);
          await t.pagina.screenshot({ path: file, fullPage: !mobile ? false : false });
          fatte.push(path.basename(file));
        };
        const tema_ = async t => {
          await t.pagina.evaluate(scelta => { localStorage.setItem('llitalia.tema', scelta); if (window.temaApp) window.temaApp.imposta(scelta); }, tema);
        };
        const A = await b.dispositivo(`A-${dove}-${tema}`, 'Anna Prova', { opzioni });
        await tema_(A);
        await b.vai(A, '#/decisioni', '#dec-aperte .dec-riga');
        await scatta(A, 'elenco');
        await b.vai(A, '#/decisioni/scheda?id=1', '#dec-opzioni');
        await scatta(A, 'scheda');
        if (!mobile) {
          await b.vai(A, '#/home', '#dec-home .rie-riga');
          await scatta(A, 'home');
        }
        const F = await b.dispositivo(`F-${dove}-${tema}`, 'Amministratore di prova', { opzioni });
        await tema_(F);
        const r7 = b.finta.dati.find(x => x.ID === 7);
        const prima = { ...r7 };
        Object.assign(r7, { Stato: 'Risposta', Risposta: 'Seconda', Scelta: 2, RispostoDa: 'Amministratore di prova', RispostoDaId: 'amministratore-di-prova', RispostoIl: new Date().toISOString() });
        await b.vai(F, '#/decisioni', '#dec-vuoto');
        await scatta(F, 'vuoto');
        Object.assign(r7, prima);
        for (const t of [A, F]) await t.contesto.close();
      }
    }
  } finally {
    await browser.close();
    await flow.chiudi();
    await statico.chiudi();
  }
  console.log(`${fatte.length} schermate in ${DESTINAZIONE}`);
  fatte.forEach(x => console.log(`  ${x}`));
}

main().catch(e => { console.error('FALLITO:', e.stack || e.message); process.exit(1); });
