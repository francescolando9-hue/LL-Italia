// Tavole dei ritocchi della terza prova, Fatture (0.73.0), per il Designer, prima del rilascio:
//   1 elenco-scheda  l'elenco per gruppo, la scheda della 101/2026 (due righe, codifica per riga)
//   2 proposta       fattura a riga sola: «Fase · proposta»
//   3 manca          fattura senza proposta: «Per salvare mancano: …» e i campi col bordo «manca»
//   4 errore         «Non salvata. Commessa non presente nell'elenco: …» sotto la barra
//   5 autorizza-tutte il pannello di «Autorizza tutte · N»
//   6 da-pagare      «Da pagare» con la colonna «In contabilità» (solo da PC)
// più, al telefono, il riepilogo del giro e «Da pagare».
//
// Fotografa la schermata com'era prima delle due conferme separate (22/12/2026): sul giro di oggi si ferma, perché i
// gruppi e i pulsanti sono altri. Per il giro delle fatture di oggi: schermate-0780-giro-fatture.js.
// NON è un collaudo (il nome non comincia con due cifre). Si usa a mano:
//   DESTINAZIONE=<cartella> node collaudi/schermate-0770-fatture.js
// Nome delle PNG: AppRitocchiFatture[Schermata][larghezza][Chiaro|Scuro][AAAAMMGGhhmm]Claude.png (PascalCase),
// a 1536 in chiaro e scuro, a 390 (telefono) in chiaro e scuro, a viewport (non a pagina intera). Banco come il collaudo 107, DATI INVENTATI.
const fs = require('fs');
const path = require('path');
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const PORTA = aiuto.PORTA_APP + 64;
const ALTEZZE = { 1536: 864, 390: 844 };
const due = n => String(n).padStart(2, '0');
const ORA = process.env.ORA || (() => { const g = new Date(); return `${g.getFullYear()}${due(g.getMonth() + 1)}${due(g.getDate())}${due(g.getHours())}${due(g.getMinutes())}`; })();
const attesa = ms => new Promise(r => setTimeout(r, ms));
const campo = n => `.gf-codifica-tutta [data-campo="${n}"]`;

async function principale() {
  const browser = await aiuto.apriBrowser();
  const registro = aiuto.creaRegistro('Tavole ritocchi Fatture');
  const scritte = [];
  fs.mkdirSync(DESTINAZIONE, { recursive: true });

  async function conBanco(fai) {
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    const aperti = [];
    try { await fai(banco, aperti); } finally {
      for (const t of aperti) await t.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  }
  async function dispositivo(banco, aperti, larghezza, telefono, persona = 'Mario Rossi') {
    const t = await aiuto.nuovoTelefono(browser, telefono
      ? { viewport: { width: larghezza, height: ALTEZZE[larghezza] }, isMobile: true, hasTouch: true }
      : { viewport: { width: larghezza, height: ALTEZZE[larghezza] }, isMobile: false, hasTouch: false });
    aperti.push(t);
    await t.pagina.goto(`${banco.app.indirizzo}/banco?persona=${encodeURIComponent(persona)}${telefono ? '' : '&tipo=pc'}`);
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
    const pascal = nome.replace(/^\d-/, '').split('-').map(x => x.charAt(0).toUpperCase() + x.slice(1)).join('');
    const file = path.join(DESTINAZIONE, `AppRitocchiFatture${pascal}${larghezza}${tema === 'scuro' ? 'Scuro' : 'Chiaro'}${ORA}Claude.png`);
    await p.screenshot({ path: file, fullPage: false });
    registro.controlla(`${dove}: tavola scritta`, fs.existsSync(file) && fs.statSync(file).size > 5000, path.basename(file));
    scritte.push(file);
  }
  const apriFattura = async (p, k) => {
    await p.click(`.gf-riga[data-chiave="${k.replace(/"/g, '\\"')}"]`);
    await p.waitForFunction(kk => document.querySelector('.gf-fattura')?.dataset.chiave === kk, k, { timeout: 10000 });
    await attesa(400);
  };

  for (const tema of ['chiaro', 'scuro']) {
    registro.titolo(`Da PC: 1536, ${tema}`);
    await conBanco(async (banco, aperti) => {
      const M = await dispositivo(banco, aperti, 1536, false);
      const p = M.pagina;
      await p.evaluate(x => window.temaApp.imposta(x), tema);
      await p.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`);
      await p.reload();
      await p.waitForSelector('.gf-riga', { timeout: 20000 });
      await p.waitForSelector('.gf-fattura', { timeout: 20000 }).catch(() => {});
      const st = banco.archivioGiro.stato;
      const k101 = st.coda[1].Chiave;
      const una = st.coda.find(c => st.righe.filter(r => r.Chiave === c.Chiave).length === 1 && st.righe.find(r => r.Chiave === c.Chiave).Commessa && c.Blocco !== 'AAutomatica');
      await apriFattura(p, k101);
      await scatta(p, { larghezza: 1536, tema, nome: '1-elenco-scheda', controlla: ['Pronte da autorizzare', 'Autorizza tutte', 'Per l\'ufficio', 'Fatture 60 = Da codificare 51'] });
      await apriFattura(p, una.Chiave);
      await scatta(p, { larghezza: 1536, tema, nome: '2-proposta', controlla: ['Fase · proposta'] });
      const k106 = st.coda[6].Chiave;
      await apriFattura(p, k106);
      await scatta(p, { larghezza: 1536, tema, nome: '3-manca', controlla: ['Per salvare mancano: commessa, fase, attività, lavorazione.'] });
      // 4: il server rifiuta la commessa.
      const lav = await p.evaluate(async () => (await import('./modules/giro-fatture/servizio.js')).chiama('scelte')).then(s => s.lavorazioni[0]);
      const cantiere = (await p.$$eval(`${campo('commessa')} option`, x => x.map(o => o.value))).find(v => v && v !== 'UFF' && v !== '__altra');
      await p.selectOption(campo('commessa'), cantiere); await p.selectOption(campo('fase'), lav.fase);
      await p.selectOption(campo('attivita'), lav.attivita); await p.selectOption(campo('lavorazione'), lav.codice);
      await p.context().route(u => u.pathname.endsWith('/giro-fatture'), async rotta => {
        if (/"azione":"decidi"/.test(rotta.request().postData() || '')) await rotta.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ esito: 'commessa_non_trovata' }) });
        else await rotta.continue();
      });
      await p.click('#gf-salva');
      await p.waitForSelector('.gf-errore-comando', { timeout: 8000 });
      await attesa(300);
      await scatta(p, { larghezza: 1536, tema, nome: '4-errore', controlla: ['Non salvata. Commessa non presente nell\'elenco: avvisa'] });
      await p.click('.gf-errore-comando .gf-chiudi-avviso').catch(() => {});
      await p.click('.gf-blocco-gruppo[data-blocco="PreautorizzateBCD"]');
      await p.waitForSelector('#gf-conferma-blocco', { timeout: 5000 });
      await attesa(300);
      await scatta(p, { larghezza: 1536, tema, nome: '5-autorizza-tutte', controlla: ['Autorizza tutte'] });
    });
    await conBanco(async (banco, aperti) => {
      banco.archivioGiro.registra();
      const P = await dispositivo(banco, aperti, 1536, false, 'Paola Riva');
      const p = P.pagina;
      await p.evaluate(x => window.temaApp.imposta(x), tema);
      await p.goto(`${banco.app.indirizzo}/index.html#/da-pagare`);
      await p.reload();
      await p.waitForSelector('.dp-elenco', { timeout: 20000 });
      await attesa(400);
      await scatta(p, { larghezza: 1536, tema, nome: '6-da-pagare', controlla: ['In contabilità'] });
    });
  }
  for (const tema of ['chiaro', 'scuro']) {
    registro.titolo(`Telefono: 390, ${tema}`);
    await conBanco(async (banco, aperti) => {
      const T = await dispositivo(banco, aperti, 390, true);
      const p = T.pagina;
      await p.evaluate(x => window.temaApp.imposta(x), tema);
      await p.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`);
      await p.reload();
      await p.waitForSelector('.gf-telefono', { timeout: 20000 });
      await attesa(500);
      await scatta(p, { larghezza: 390, tema, nome: 'telefono-riepilogo', controlla: ['Da codificare', 'Da autorizzare'] });
    });
    await conBanco(async (banco, aperti) => {
      banco.archivioGiro.registra();
      const T = await dispositivo(banco, aperti, 390, true, 'Paola Riva');
      const p = T.pagina;
      await p.evaluate(x => window.temaApp.imposta(x), tema);
      await p.goto(`${banco.app.indirizzo}/index.html#/da-pagare`);
      await p.reload();
      await p.waitForSelector('.dp-scheda', { timeout: 20000 });
      await attesa(500);
      await scatta(p, { larghezza: 390, tema, nome: 'telefono-da-pagare', controlla: ['registrata in contabilità'] });
    });
  }
  registro.dice('tavole', `${scritte.length} in ${DESTINAZIONE}`);
  await browser.close();
  console.log(registro.falliti ? `\n${registro.falliti} controlli falliti.` : '\nTutto a posto.');
  process.exit(registro.falliti ? 1 : 0);
}
principale().catch(e => { console.error(e); process.exit(1); });
