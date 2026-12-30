// Schermate dell'usabilità (0.63.1, parte B): le stesse pagine prima e dopo,
// telefono 390×844 e PC 1920×1080, chiaro e scuro. Si scatta la parte alta
// della pagina (quella che si vede aprendola), dove stanno Indietro, titolo e
// azione principale.
//
// NON è un collaudo (il nome non comincia con due cifre). Si usa a mano:
//   DESTINAZIONE=<cartella> PREFISSO=prima COLLAUDI_PORTA=8172 node collaudi/schermate-0631-usabilita.js
//
// Dati: solo INVENTATI, dal banco (collaudi/banco-usabilita.js); prima di ogni
// schermata si controlla che a video non compaia un nome o un indirizzo vero.
const fs = require('fs');
const path = require('path');
const aiuto = require('./aiuto');
const { creaBanco, operatoriVeri, SIGLE_VERE } = require('./banco-usabilita');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const PREFISSO = process.env.PREFISSO || 'prima';
const PORTA = Number(process.env.COLLAUDI_PORTA) || 8172;
const RADICE = path.join(__dirname, '..');
const VERI_SIGLE = SIGLE_VERE;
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
        p.on('response', r => { if (r.status() === 404) console.log(`${dove} ${tema}: 404 ${new URL(r.url()).pathname}`); });
        await p.goto(`${app.indirizzo}/banco`);
        await p.waitForURL(/index\.html/);
        await p.evaluate(scelta => {
          localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Persona di prova' }));
          if (window.temaApp) window.temaApp.imposta(scelta);
          localStorage.setItem('llitalia.tema', scelta);
        }, tema);
        await p.evaluate(async () => {
          const a = await import('./core/accesso.js');
          const { idDispositivo } = await import('./core/dispositivo.js');
          await a.chiamaAccesso('chiedi', { nome: 'Dispositivo di prova', tipo: 'pc', idDispositivo: await idDispositivo() });
          await a.aggiornaAccesso();
        });
        await p.evaluate(s => window.temaApp && window.temaApp.imposta(s), tema);
        // Una segnalazione inventata, aperta e passata come la passa l'app.
        const idSegn = await p.evaluate(async () => {
          const a = await import('./core/accesso.js');
          const s = JSON.parse(localStorage.getItem('llitalia.segnalazioni'));
          const id = crypto.randomUUID();
          const corpo = await a.conFirma({
            token: s.token, azione: 'apertura', idClient: crypto.randomUUID(), idSegnalazione: id, operatore: 'Mario Rossi', passaA: 'Operaio Uno',
            titolo: 'Luce scale spenta', testo: 'Prova: la luce delle scale non si accende.', commessa: 'CED', ambito: 'Parti comuni', piano: '', unita: '', parteComune: 'Tutto l\'edificio',
            dataIntervento: new Date().toISOString(), idDispositivo: 'dispositivo-prova-0631', versioneApp: '0.63.1', foto: [],
          }, 'segnalazioni');
          await fetch(s.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
          return id;
        });

        const scatta = async nome => {
          await p.waitForTimeout(500);
          const trovati = await p.evaluate(CONTROLLO_VERO, { nomi: [...operatoriVeri, ...viaVera], sigle: VERI_SIGLE });
          if (trovati.length) throw new Error(`«${nome}»: compare un dato vero a video: ${trovati.join(', ')}`);
          const file = `${PREFISSO}-${dove}-${nome}-${tema}.png`;
          await p.evaluate(() => window.scrollTo(0, 0));
          await p.screenshot({ path: path.join(DESTINAZIONE, file) });
          elenco.push(file);
        };
        const vai = async (hash, selettore) => {
          await p.goto(`${app.indirizzo}/index.html${hash}`);
          await p.waitForSelector(selettore, { timeout: 20000 });
        };

        await vai('#/home', mobile ? '.tessera, .modulo, main a' : '.home-pc');
        await scatta('01-home');
        await vai('#/segnalazioni', 'main');
        await p.waitForTimeout(1200);
        await scatta('02-segnalazioni');
        await vai(`#/segnalazioni/scheda?id=${idSegn}`, 'main');
        await p.waitForTimeout(1200);
        await scatta('03-segnalazione-scheda');
        await vai('#/segnalazioni/nuova', 'main form, main select');
        await scatta('04-segnalazione-nuova');
        await vai('#/stato-fatture', 'main select');
        await p.selectOption('main select', 'CED');
        await p.click('main button[type="submit"], main button:has-text("Cerca")');
        await p.waitForTimeout(1500);
        await scatta('05-fatture-risultati');
        const apri = await p.$('main a:has-text("Apri la scheda"), main button:has-text("Apri la scheda"), main .sf-pc-riga, main tbody tr');
        if (apri) { await apri.click(); await p.waitForTimeout(1500); await scatta('06-fattura-scheda'); }
        await vai('#/magazzino/CED/fornitori', mobile ? '.mg-pf-blocco' : '.mg-pf-pc');
        await scatta('07-magazzino-cantiere');
        await vai('#/magazzino/CED/bolle', 'main');
        await p.waitForTimeout(1200);
        await scatta('08-magazzino-bolle');
        await vai('#/sal', 'main');
        await p.waitForTimeout(1200);
        await scatta('09-sal');
        await p.click('main a[href*="#/sal/scheda"]');
        await p.waitForTimeout(1500);
        await scatta('10-sal-scheda');
        await vai('#/bolle', 'main select');
        await scatta('11-bolle');
        await vai('#/bolle/storico', 'main');
        await p.waitForTimeout(800);
        await scatta('12-bolle-inviate');
        await vai('#/foto', 'main select');
        await scatta('13-foto');
        await vai('#/impostazioni', 'main');
        await p.waitForTimeout(600);
        await scatta('14-impostazioni');
        await vai('#/gestione', 'main');
        await p.waitForTimeout(1500);
        await scatta('15-gestione');
        // Chieste dal Designer (ritorno del 09/12/2026 23:55, §3): la scelta
        // d'esito nella validazione delle fatture e la testata stretta a 360.
        await vai('#/stato-fatture?cantiere=CED', '.sf-riga, .sf-pc-riga');
        await p.waitForTimeout(800);
        const scheda = await p.$('main .sf-apri-scheda, main .sf-riga-tocca');
        if (scheda) { await scheda.click(); await p.waitForTimeout(1500); }
        const rivedere = await p.$('#sf-scelte [data-esito="Da rivedere"]');
        if (rivedere) {
          await rivedere.click();
          await p.waitForTimeout(400);
          await rivedere.scrollIntoViewIfNeeded();
          const r = await rivedere.boundingBox();
          await p.waitForTimeout(300);
          const file = `${PREFISSO}-${dove}-16-validazione-da-rivedere-${tema}.png`;
          await p.screenshot({ path: path.join(DESTINAZIONE, file), clip: { x: 0, y: Math.max(0, r.y - 260), width: w, height: Math.min(h, 520) } });
          elenco.push(file);
        } else console.log(`${dove} ${tema}: nessuna fattura da validare a video, schermata 16 saltata`);
        if (mobile) {
          await p.setViewportSize({ width: 360, height: 780 });
          await vai('#/segnalazioni', 'main');
          await p.waitForTimeout(1000);
          await scatta('17-testata-360');
        }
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
