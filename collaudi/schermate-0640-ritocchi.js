// Schermate dei ritocchi della 0.63.2 (dentro la 0.64.0, parte C): le stesse
// pagine prima e dopo, telefono 390×844 e PC 1920×1080, chiaro e scuro.
//
// NON è un collaudo (il nome non comincia con due cifre). Si usa a mano:
//   DESTINAZIONE=<cartella> PREFISSO=prima COLLAUDI_PORTA=8177 node collaudi/schermate-0640-ritocchi.js
//
// Dati: solo INVENTATI, dal banco (collaudi/banco-usabilita.js); prima di ogni
// schermata si controlla che a video non compaia un nome o un indirizzo vero.
const fs = require('fs');
const path = require('path');
const aiuto = require('./aiuto');
const { creaBanco, preparaDispositivo, operatoriVeri, SIGLE_VERE } = require('./banco-usabilita');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const PREFISSO = process.env.PREFISSO || 'prima';
const PORTA = Number(process.env.COLLAUDI_PORTA) || 8177;
const RADICE = path.join(__dirname, '..');
const viaVera = (() => {
  const t = fs.readFileSync(path.join(RADICE, 'core', 'cantieri.js'), 'utf8');
  return [...t.matchAll(/etichetta: '[^']*? - ([^']+)'/g)].map(m => m[1]);
})();
const CONTROLLO_VERO = ({ nomi, sigle }) => {
  const testo = document.body.innerText + ' ' + [...document.querySelectorAll('option')].map(o => o.textContent).join(' ');
  const trovati = nomi.filter(n => testo.includes(n));
  for (const s of sigle) if (new RegExp(`(^|[^A-Za-z0-9.])${s.replace(/\./g, '[.]')}([^A-Za-z0-9]|$)`).test(testo)) trovati.push(s);
  return trovati;
};

async function main() {
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const banco = await creaBanco({ porta: PORTA });
  const { app } = banco;
  const browser = await aiuto.apriBrowser();
  const elenco = [];
  let errori = 0;
  try {
    for (const tema of ['chiaro', 'scuro']) {
      for (const [w, h, mobile] of [[390, 844, true], [1920, 1080, false]]) {
        const dove = mobile ? 'tel' : 'pc';
        const t = await aiuto.nuovoTelefono(browser, {
          colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile,
        });
        const p = t.pagina;
        await preparaDispositivo(p, app.indirizzo, { tema, segnalazione: false });
        await p.evaluate(s => window.temaApp && window.temaApp.imposta(s), tema);

        // `vicino`: il selettore da portare a metà schermo prima di scattare.
        const scatta = async (nome, vicino) => {
          await p.waitForTimeout(500);
          const trovati = await p.evaluate(CONTROLLO_VERO, { nomi: [...operatoriVeri, ...viaVera], sigle: SIGLE_VERE });
          if (trovati.length) throw new Error(`«${nome}»: compare un dato vero a video: ${trovati.join(', ')}`);
          if (vicino) {
            const ok = await p.evaluate(s => { const x = document.querySelector(s); if (!x) return false; x.scrollIntoView({ block: 'center' }); return true; }, vicino);
            if (!ok) console.log(`${dove} ${tema}: «${nome}» senza ${vicino}`);
          } else await p.evaluate(() => window.scrollTo(0, 0));
          await p.waitForTimeout(300);
          const file = `${PREFISSO}-${dove}-${nome}-${tema}.png`;
          await p.screenshot({ path: path.join(DESTINAZIONE, file) });
          elenco.push(file);
        };
        const vai = async (hash, selettore) => {
          await p.goto(`${app.indirizzo}/index.html${hash}`);
          await p.waitForSelector(selettore, { timeout: 20000 });
          await p.waitForTimeout(800);
        };

        // M1: bolle e ordini del Magazzino.
        await vai('#/magazzino/CED/bolle', '[data-bolla]');
        await scatta('01-magazzino-bolle');
        await p.click('[data-bolla]');
        await p.waitForTimeout(800);
        await scatta('02-magazzino-bolla-toccata', '[data-bolla]');
        await vai('#/magazzino/CED/ordini', mobile ? '.mg-riga-ordine' : '.mg-ordini-pc tbody tr');
        if (mobile) { await p.click('.mg-riga-ordine'); await p.waitForTimeout(600); }
        await scatta('03-magazzino-ordine');
        // P1: i nomi in «Cosa cambia coi livelli nuovi».
        await vai('#/gestione', 'main');
        await p.waitForTimeout(1200);
        await scatta('04-gestione-cosa-cambia', '#g-cosa-cambia');
        // Scheda fattura: «Torna ai risultati» e «Indietro».
        await vai('#/stato-fatture?cantiere=CED', '.sf-riga, .sf-pc-riga');
        const scheda = await p.$('main .sf-apri-scheda, main .sf-riga-tocca');
        if (scheda) { await scheda.click(); await p.waitForTimeout(1500); }
        await scatta('05-fattura-scheda');
        // Il quadratino sugli esiti non scelti.
        const rivedere = await p.$('#sf-scelte [data-esito="Da rivedere"]');
        if (rivedere) {
          await rivedere.click();
          await p.waitForTimeout(600);
          await scatta('06-validazione-esito', '#sf-scelte');
        } else console.log(`${dove} ${tema}: nessuna fattura da validare a video, schermata 06 saltata`);
        // Pulsanti affiancati della stessa misura (SAL).
        // Il conteggio con le righe da validare: si cerca fra quelli in elenco.
        await vai('#/sal', 'main a[href*="#/sal/scheda"]');
        const schede = await p.$$eval('main a[href*="#/sal/scheda"]', a => [...new Set(a.map(x => x.getAttribute('href')))]);
        let trovata = false;
        for (const href of schede) {
          await vai(href, 'main');
          await p.waitForTimeout(700);
          if (await p.$('.sal-azioni-esito')) { trovata = true; break; }
        }
        if (!trovata) console.log(`${dove} ${tema}: nessun conteggio con righe da validare fra ${schede.length}`);
        // Le righe che tornano sono chiuse (compatte): si apre la prima.
        await p.evaluate(() => { const d = document.querySelector('.sal-azioni-esito'); const c = d && d.closest('details'); if (c) c.open = true; });
        await scatta('07-sal-pulsanti', '.sal-azioni-esito');
        errori += t.errori.length;
        if (t.errori.length) console.log(`${dove} ${tema}: errori in console:`, t.errori.slice(0, 5));
        await t.contesto.close();
      }
    }
  } finally {
    await browser.close();
    await banco.chiudi();
  }
  console.log(`${elenco.length} schermate in ${DESTINAZIONE}; errori in console: ${errori}`);
}

main().catch(e => { console.error(e); process.exit(1); });
