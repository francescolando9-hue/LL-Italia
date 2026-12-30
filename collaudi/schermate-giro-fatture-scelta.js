// Tavole della scelta per fornitore e scadenza nel Giro fatture, per il Designer (28/12/2026).
//   ElencoSenzaFiltri, UnFornitore, FornitoreEScadenza, PannelloBloccoFiltrato, NessunRisultato, ChiusuraDelGiro,
//   PannelloBloccoSpunteTolte (riquadro aperto su tutte, poi si filtra), ProprioIl (il giorno scelto e basta) e
//   GiaScadute (solo la data con «entro il»: le scadute in testa all'elenco e contate).
// Poi «Già autorizzata» (autorizzata fuori dall'app), su un banco nuovo: GiaAutorizzataElenco (con «tutte»),
//   GiaAutorizzataScheda (scaduta: anche «scaduta il»), GiaAutorizzataRinvia (il riquadro di «Rinvia», che dice che
//   toglie l'autorizzazione) e GiaAutorizzataSaltata (il riquadro dopo il blocco)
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
const { scegliFiltro, scriviFiltro } = require('./pagina-giro-fatture');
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
  // Un banco e una pagina nuovi per ogni giro di scene.
  async function conPagina(larghezza, tema, fai) {
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    try {
      const stato = banco.archivioGiro.stato;
      scriviScadenze(stato);
      const t = await aiuto.nuovoTelefono(browser, { viewport: { width: larghezza, height: ALTEZZE[larghezza] }, isMobile: false, hasTouch: false });
      const p = t.pagina;
      p.setDefaultTimeout(10000);
      // Ogni risposta con errore col suo indirizzo: dalle pagine (contesto) e dal messaggio di console, che porta l'indirizzo anche quando la richiesta non passa dalla pagina.
      t.contesto.on('response', x => { if (x.status() >= 400) registro.dice(`risposta ${x.status()}`, x.url()); });
      p.on('console', m => { if (m.type() === 'error') registro.dice('errore in console', `${m.text()} [${m.location().url}]`); });
      await p.goto(`${banco.app.indirizzo}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
      await p.waitForURL(/index\.html/, { timeout: 20000 });
      await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
      await p.evaluate(x => window.temaApp.imposta(x), tema);
      await p.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`);
      const scrivi = async (sel, valore) => { await scriviFiltro(p, sel, valore); await attesa(900); };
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
      // Si vede davvero: nella finestra, e non nascosta sotto un contenitore che scorre.
      const vista = sel => p.$eval(sel, x => {
        const r = x.getBoundingClientRect();
        const sopra = document.elementFromPoint(r.left + r.width / 2, r.bottom - 3);
        return r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight && x.contains(sopra);
      });
      await fai({ p, stato, scatta, scrivi, vista });
      registro.controllaConsole(t.errori);
      await t.contesto.close();
    } finally { await banco.chiudi(); }
  }
  try {
    for (const larghezza of [1366, 1536]) {
      for (const tema of ['chiaro', 'scuro']) {
        await conPagina(larghezza, tema, async ({ p, stato, scatta, scrivi, vista }) => {
          // Una delle tre pronte del caso tipo è già pagata: la sua etichetta si vede anche nel riquadro.
          stato.coda.find(c => c.Chiave === chiaviDi(stato, PRONTE_DENTRO)[0]).StatoFattura = 'Pagata';
          await p.reload();
          await p.waitForSelector('.gf-fattura', { timeout: 20000 });
          await attesa(2500);
          await scatta('ElencoSenzaFiltri', ['Scade il']);
          await scrivi('#gf-f-fornitore', PARTE);
          await scatta('UnFornitore', [FORNITORE, '9 di 55 fatture', 'Togli i filtri', 'Scaduta il']);
          await scrivi('#gf-f-scadenza', ENTRO);
          await scatta('FornitoreEScadenza', ['6 di 55 fatture', '2 senza scadenza restano fuori', '1 già scaduta', 'Nota di credito del']);
          await scegliFiltro(p, '#gf-f-modo', 'proprio');
          await attesa(900);
          await scatta('ProprioIl', ['3 di 55 fatture', '2 senza scadenza restano fuori']);
          await scegliFiltro(p, '#gf-f-modo', 'entro');
          await attesa(900);
          await scrivi('#gf-f-fornitore', '');
          // La nota di credito deve stare nell'inquadratura: se l'elenco la porta fuori, si scorre fino a lei.
          const rigaNota = `.gf-riga[data-chiave="${stato.coda[43].Chiave}"]`;
          await p.$eval(rigaNota, x => x.scrollIntoView({ block: 'center' }));
          registro.controlla(`GiaScadute a ${larghezza}, ${tema}: la nota di credito è nell'inquadratura`, await vista(rigaNota));
          await scatta('GiaScadute', ['già scadute', 'Scaduta il', 'Nota di credito del']);
          await scrivi('#gf-f-fornitore', PARTE);
          await aiuto.riapriElenco(p);
          await p.click('.gf-blocco-gruppo[data-gruppo="pronte"]');
          await p.waitForSelector('#gf-conferma-blocco');
          await scatta('PannelloBloccoFiltrato', ['Autorizza 4 fatture', 'spuntate 4 di 4', 'Già pagata', 'Scaduta il', '1 già scaduta', 'Nota di credito del']);
          await p.click('#gf-annulla-pannello');
          await p.click('#gf-togli-filtri');
          await attesa(900);
          await aiuto.riapriElenco(p);
          await p.click('.gf-blocco-gruppo[data-gruppo="pronte"]');
          await p.waitForSelector('#gf-conferma-blocco');
          await scrivi('#gf-f-fornitore', PARTE);
          await scrivi('#gf-f-scadenza', ENTRO);
          const voceNota = `label:has(.gf-in-blocco[value="${stato.coda[43].Chiave}"])`;
          // La barra dei pulsanti resta in fondo al riquadro e coprirebbe la voce: si scorre di quanto basta a liberarla,
          // così restano in vista anche la frase del filtro e le spunte tolte.
          await p.$eval(voceNota, x => {
            const barra = document.querySelector('.gf-pannello-barra').getBoundingClientRect();
            let su = x.parentElement;
            while (su && !(su.scrollHeight > su.clientHeight && /auto|scroll/.test(getComputedStyle(su).overflowY))) su = su.parentElement;
            const sotto = x.getBoundingClientRect().bottom - barra.top + 8;
            if (su && sotto > 0) su.scrollTop += sotto;
          });
          registro.controlla(`PannelloBloccoSpunteTolte a ${larghezza}, ${tema}: la nota di credito è nell'inquadratura`, await vista(voceNota));
          await scatta('PannelloBloccoSpunteTolte', ['spunte tolte', 'Nota di credito del']);
          await p.click('#gf-annulla-pannello');
          await scrivi('#gf-f-fornitore', 'nessuno con questo nome');
          await scatta('NessunRisultato', ['Nessuna fattura con questi filtri.', '0 di 55 fatture']);
          await p.click('#gf-togli-filtri');
          await attesa(900);
          await p.click('#gf-chiudi');
          await p.waitForSelector('#gf-conferma-chiudi');
          await scatta('ChiusuraDelGiro', ['chi ha «Da pagare» riceve la notifica']);
        });
        await conPagina(larghezza, tema, async ({ p, stato, scatta, scrivi }) => {
          // Come le scrive il giro: la prima pronta è «ancora da pagare», la scaduta «Scaduta, autorizzata».
          const [una, scaduta, altra] = chiaviDi(stato, PRONTE_DENTRO);
          const giaFuori = (k, StatoFattura) => Object.assign(stato.coda.find(c => c.Chiave === k), { StatoFattura, AggiornataIl: new Date().toISOString() });
          giaFuori(una, 'Autorizzata, ancora da pagare');
          giaFuori(scaduta, 'Scaduta, autorizzata');
          await p.reload();
          await p.waitForSelector('.gf-fattura', { timeout: 20000 });
          await attesa(2500);
          await scrivi('#gf-f-fornitore', PARTE);
          await aiuto.riapriElenco(p);
          await scegliFiltro(p, '#gf-filtro', 'tutte');
          await attesa(900);
          // Le già autorizzate stanno in fondo: si scorre fino a loro, e devono stare nell'inquadratura.
          const riga = `.gf-riga[data-chiave="${scaduta}"]`;
          await p.$eval(riga, x => x.scrollIntoView({ block: 'center' }));
          registro.controlla(`la riga «Già autorizzata» è nell'inquadratura a ${larghezza}, ${tema}`, await p.$eval(riga, x => { const r = x.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight && /Già autorizzata/.test(x.innerText); }));
          await scatta('GiaAutorizzataElenco', ['Già autorizzata', 'Scaduta il']);
          await aiuto.riapriElenco(p);
          await p.click(`.gf-riga[data-chiave="${scaduta}"]`);
          await p.waitForFunction(k => document.querySelector('.gf-fattura')?.dataset.chiave === k, scaduta, { timeout: 15000 });
          await scatta('GiaAutorizzataScheda', ['Già autorizzata', 'non si autorizza di nuovo', 'scaduta il']);
          await p.click('#gf-rinvia');
          await p.waitForSelector('#gf-pannello-testo');
          await scatta('GiaAutorizzataRinvia', ['Così togli l\'autorizzazione già data.', 'Nota per il rinvio']);
          await p.click('#gf-annulla-testo');
          await aiuto.riapriElenco(p);
          await p.click('.gf-blocco-gruppo[data-gruppo="pronte"]');
          await p.waitForSelector('#gf-conferma-blocco');
          giaFuori(altra, 'Autorizzata, ancora da pagare');
          await p.click('#gf-conferma-blocco');
          await p.waitForFunction(() => /già autorizzata: non si autorizza/.test(document.querySelector('.gf-sopra')?.innerText || ''), null, { timeout: 20000 });
          await scatta('GiaAutorizzataSaltata', ['La fattura era già autorizzata']);
        });
      }
    }
  } finally { await browser.close(); }
  console.log(registro.falliti ? `\n${registro.falliti} controlli falliti.` : '\nTutto a posto.');
  process.exit(registro.falliti ? 1 : 0);
}

principale().catch(e => { console.error(e); process.exit(1); });
