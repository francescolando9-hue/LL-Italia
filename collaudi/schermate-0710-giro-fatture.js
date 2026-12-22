// Tavole della codifica del giro fatture (0.71.0) per il Designer, prima del rilascio:
//   1 uff-gen        UFF con la fase gen (attività e lavorazione spente, «non serve su UFF»)
//   2 uff-cespiti    UFF con la fase cespiti (fase di ambito generale del master)
//   3 cantiere-extra cantiere con la fase Extra (attività e lavorazione spente)
//   4 cantiere-terna cantiere con fase, attività e lavorazione
//   5 errore         «Salva» su un cantiere con la fase Extra, rifiutato dal database sulla fase
//                    (52009 simulato: per esempio la fase tolta dal master fra lettura e scrittura):
//                    fase_non_valida. Col database in esercizio dal 18/12/2026 16:1x UFF non dà più
//                    errore, e dall'app una fase sbagliata non si sceglie: il rifiuto lo si simula.
//   6 blocco         conferma in blocco: 6a il pannello, 6b l'esito con una fattura saltata (proposta incompleta)
// più, al telefono, il riepilogo (il giro si fa da PC: la codifica al telefono non c'è).
//
// Fotografa la 0.71.0: sul giro di oggi si ferma, perché «Conferma in blocco» in testa non c'è più (0.73.0).
// Per il giro delle fatture di oggi: schermate-0780-giro-fatture.js.
// NON è un collaudo (il nome non comincia con due cifre). Si usa a mano:
//   DESTINAZIONE=<cartella> node collaudi/schermate-0710-giro-fatture.js
// Nome delle PNG: AppGiroFatture0710-[larghezza]-[tema]-[schermata]-[AAAAMMGGhhmm]Claude.png,
// a 1536 e 1920 in chiaro e scuro, a 360 in chiaro e scuro.
//
// Banco del collaudo 107: creaBanco({ giroFatture: true }) con l'archivio finto del giro
// (funzioni/collaudi/archivio-giro-fatture-finto.js), DATI INVENTATI. Chi guarda è Mario Rossi
// (autorizza). Un banco nuovo per ogni larghezza e tema, perché la conferma in blocco cambia i dati.
// La fattura delle tavole 1–5 è la 106/2026 (senza proposta). Per la 6 una riga di una fattura
// già spuntata perde la lavorazione dopo l'apertura del pannello: la funzione la salta.
const fs = require('fs');
const path = require('path');
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const PORTA = aiuto.PORTA_APP + 50;
const ALTEZZE = { 1536: 864, 1920: 1080, 360: 780 };
const due = n => String(n).padStart(2, '0');
const ORA = (() => { const g = new Date(); return `${g.getFullYear()}${due(g.getMonth() + 1)}${due(g.getDate())}${due(g.getHours())}${due(g.getMinutes())}`; })();
const attesa = ms => new Promise(r => setTimeout(r, ms));
const campo = n => `.gf-codifica-tutta [data-campo="${n}"]`;

async function principale() {
  const browser = await aiuto.apriBrowser();
  const registro = aiuto.creaRegistro('Tavole 0.71.0 giro fatture');
  const scritte = [];
  fs.mkdirSync(DESTINAZIONE, { recursive: true });

  async function conBanco(fai) {
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    const aperti = [];
    try {
      await fai(banco, aperti);
    } finally {
      for (const t of aperti) await t.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  }
  async function dispositivo(banco, aperti, larghezza, telefono) {
    const t = await aiuto.nuovoTelefono(browser, telefono
      ? { viewport: { width: larghezza, height: ALTEZZE[larghezza] }, isMobile: true, hasTouch: true }
      : { viewport: { width: larghezza, height: ALTEZZE[larghezza] }, isMobile: false, hasTouch: false });
    aperti.push(t);
    const base = banco.app.indirizzo;
    await t.pagina.goto(`${base}/banco?persona=${encodeURIComponent('Mario Rossi')}${telefono ? '' : '&tipo=pc'}`);
    await t.pagina.waitForURL(/index\.html/, { timeout: 20000 });
    await t.pagina.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
    return t;
  }
  async function scatta(p, { larghezza, tema, nome, controlla = [] }) {
    const dove = `${nome} a ${larghezza}, ${tema}`;
    const tx = (await p.evaluate(() => (document.querySelector('#vista') || document.body).innerText)).replace(/\s+/g, ' ');
    for (const w of controlla) registro.controlla(`${dove}: «${w}»`, tx.includes(w), tx.slice(0, 160));
    const largo = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    registro.controlla(`${dove}: niente scorrimento di lato`, largo <= 0, `${largo} px`);
    const file = path.join(DESTINAZIONE, `AppGiroFatture0710-${larghezza}-${tema}-${nome}-${ORA}Claude.png`);
    await p.screenshot({ path: file, fullPage: false });
    registro.controlla(`${dove}: tavola scritta`, fs.existsSync(file) && fs.statSync(file).size > 5000, path.basename(file));
    scritte.push(file);
  }
  const scegli = async (p, n, v) => { await p.selectOption(campo(n), v).catch(() => {}); await attesa(250); };

  for (const larghezza of [1536, 1920]) {
    for (const tema of ['chiaro', 'scuro']) {
      registro.titolo(`Da PC: ${larghezza}, ${tema}`);
      await conBanco(async (banco, aperti) => {
        const M = await dispositivo(banco, aperti, larghezza, false);
        const p = M.pagina;
        await p.evaluate(x => window.temaApp.imposta(x), tema);
        await p.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`);
        await p.reload();
        await p.waitForSelector('.gf-riga', { timeout: 20000 });
        await p.waitForSelector('.gf-fattura', { timeout: 20000 }).catch(() => {});
        const k106 = banco.archivioGiro.stato.coda[6].Chiave;
        await p.click(`.gf-riga[data-chiave="${k106.replace(/"/g, '\\"')}"]`);
        await p.waitForSelector(campo('fase'), { timeout: 10000 });
        const lav = await p.evaluate(async () => (await import('./modules/giro-fatture/servizio.js')).chiama('scelte')).then(s => s.lavorazioni[0]);
        const cantiere = (await p.$$eval(`${campo('commessa')} option`, x => x.map(o => o.value))).find(v => v && v !== 'UFF' && v !== '__altra');
        const fattura = () => p.$eval('.gf-fattura', x => x.scrollIntoView({ block: 'start' })).catch(() => {});

        await scegli(p, 'commessa', 'UFF'); await scegli(p, 'fase', 'gen'); await fattura();
        await scatta(p, { larghezza, tema, nome: '1-uff-gen', controlla: ['non serve su UFF'] });
        await scegli(p, 'fase', 'cespiti');
        await scatta(p, { larghezza, tema, nome: '2-uff-cespiti', controlla: ['cespiti', 'non serve su UFF'] });
        await scegli(p, 'commessa', cantiere); await scegli(p, 'fase', 'Extra');
        await scatta(p, { larghezza, tema, nome: '3-cantiere-extra', controlla: ['non serve per questa fase'] });
        await scegli(p, 'fase', lav.fase); await scegli(p, 'attivita', lav.attivita); await scegli(p, 'lavorazione', lav.codice);
        await scatta(p, { larghezza, tema, nome: '4-cantiere-terna', controlla: [lav.nome] });
        // 5: la prossima scrittura il database la rifiuta sulla fase (52009, simulato una volta sola).
        await scegli(p, 'fase', 'Extra');
        const scrivi = banco.archivioGiro.scriviDecisioni;
        banco.archivioGiro.scriviDecisioni = async () => {
          banco.archivioGiro.scriviDecisioni = scrivi;
          throw Object.assign(new Error('ScriviDecisione: la fase non e\' in uso nel master.'), { number: 52009 });
        };
        await p.click('#gf-salva');
        await p.waitForSelector('.gf-avviso[data-caso="fase_non_valida"]', { timeout: 10000 }).catch(() => {});
        await attesa(300);
        await scatta(p, { larghezza, tema, nome: '5-errore', controlla: ['Questa fase non è accettata per questa commessa.'] });
        // 6: il pannello della conferma in blocco (6a), poi una riga perde la lavorazione e si conferma (6b).
        await p.click('.gf-avviso[data-caso="fase_non_valida"] .gf-chiudi-avviso').catch(() => {});
        await attesa(300);
        await p.click('#gf-blocco');
        await p.waitForSelector('#gf-conferma-blocco', { timeout: 5000 });
        await attesa(300);
        await scatta(p, { larghezza, tema, nome: '6a-blocco-pannello', controlla: ['Conferma in blocco'] });
        const kSalta = await p.$eval('.gf-in-blocco:checked', x => x.value);
        banco.archivioGiro.stato.righe.find(r => r.Chiave === kSalta).Lavorazione = null;
        await p.click('#gf-conferma-blocco');
        await p.waitForSelector('.gf-avviso[data-caso="blocco_saltate"]', { timeout: 15000 }).catch(() => {});
        await attesa(500);
        await p.evaluate(() => document.querySelector('.gf-avviso[data-caso="blocco_saltate"]')?.scrollIntoView({ block: 'center' }));
        await scatta(p, { larghezza, tema, nome: '6b-blocco-esito', controlla: ['1 fattura è rimasta da fare: proposta incompleta o già decisa.'] });
      });
    }
  }
  for (const tema of ['chiaro', 'scuro']) {
    registro.titolo(`Telefono: 360, ${tema}`);
    await conBanco(async (banco, aperti) => {
      const T = await dispositivo(banco, aperti, 360, true);
      const p = T.pagina;
      await p.evaluate(x => window.temaApp.imposta(x), tema);
      await p.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`);
      await p.reload();
      await p.waitForSelector('.gf-telefono', { timeout: 20000 });
      await attesa(500);
      await scatta(p, { larghezza: 360, tema, nome: 'telefono-riepilogo', controlla: ['Il giro si fa da PC: qui vedi a che punto è.'] });
    });
  }
  registro.dice('tavole', `${scritte.length} in ${DESTINAZIONE}`);
  await browser.close();
  console.log(registro.falliti ? `\n${registro.falliti} controlli falliti.` : '\nTutto a posto.');
  process.exit(registro.falliti ? 1 : 0);
}
principale().catch(e => { console.error(e); process.exit(1); });
