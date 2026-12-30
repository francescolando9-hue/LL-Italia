// Schermate del Magazzino (0.62.0, consegna §B) per il Responsabile e il
// Designer. Telefono 390 e PC 1536, chiaro e scuro.
//
//   01 scelta del cantiere;  02 bolle;  03 ordini aperti (al telefono con un
//   ordine aperto);  04 arrivato in cantiere (dopo il 10/12);  05 arrivato
//   prima del 10/12;  06 elenco che non risponde (SharePoint occupato).
//
// NON è un collaudo (il nome non comincia con due cifre: esegui.js non lo
// lancia). Si usa a mano:
//   DESTINAZIONE=<cartella> node collaudi/schermate-0620-magazzino.js
//
// Dati: solo INVENTATI. Le funzioni sono quelle VERE su tabelle in memoria e
// sulle liste finte del Magazzino; nel codice servito le sigle e gli indirizzi
// dei cantieri e i nomi veri sono sostituiti (come in schermate-0590.js), e
// prima di ogni schermata si controlla che a video non compaia un dato vero.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');
const aiuto = require('./aiuto');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const RADICE = path.join(__dirname, '..');
const TOKEN = 'LLI-SEGN-schermate';
const PORTA = Number(process.env.COLLAUDI_PORTA) || 8177;

const SIGLE = [
  ['SNZ2.1', 'DUN1'], ['SNZ2.2', 'DUN2'], ['SNZ', 'DUN'], ['MNG', 'CED'], ['MAR', 'BOS'], ['BRU', 'FAG'],
  ['MRS', 'GIN'], ['SNU', 'ELM'], ['TN1', 'HAL'],
];
const ETICHETTE = [
  ['MAR - Caselle Torinese', 'BOS - via dei Tigli 8'], ['SNZ2.2 - Settimo Torinese', 'DUN2 - via delle Rose 21'],
  ['MNG - via Monginevro 181', 'CED - via degli Abeti 14'], ['BRU - urbanizzazioni via Bardonecchia', 'FAG - urbanizzazioni via dei Faggi'],
  ['MRS - via Marsigli 11-13-15', 'GIN - via delle Ginestre 3'], ['SNU - urbanizzazioni Settimo Torinese', 'ELM - urbanizzazioni via degli Olmi'],
  ['SNZ2.1 - via Eva Mameli Calvino 7', 'DUN1 - via dei Pioppi 7'], ['TN1 - San Maurizio Canavese', 'HAL - via dei Noccioli 5'],
];
const VERI_SIGLE = ['SNZ2.1', 'SNZ2.2', 'SNZ', 'MNG', 'MAR', 'BRU', 'MRS', 'SNU', 'TN1', 'ALB'];
const operatoriVeri = (() => {
  const t = fs.readFileSync(path.join(RADICE, 'core', 'operatori.js'), 'utf8');
  return [...t.matchAll(/^\s*'([A-Z][^']+)',?\s*$/gm)].map(m => m[1]).filter(n => n !== 'Riunione');
})();
const viaVera = (() => {
  const t = fs.readFileSync(path.join(RADICE, 'core', 'cantieri.js'), 'utf8');
  return [...t.matchAll(/etichetta: '[^']*? - ([^']+)'/g)].map(m => m[1]);
})();
const confine = s => new RegExp(`(?<![A-Za-z0-9.])${s.replace(/\./g, '[.]')}(?![A-Za-z0-9]|[.][0-9])`, 'g');

function sostituisci(testo) {
  let t = testo;
  for (const [da, a] of ETICHETTE) t = t.split(da).join(a);
  for (const [da, a] of SIGLE) t = t.replace(confine(da), a);
  operatoriVeri.forEach(n => { t = t.split(n).join('Persona di prova'); });
  return t.replace(/\bFrancesco\b/g, 'Carlo').replace(/\bMaurizio\b/g, 'Marco');
}

function avviaStaticoSostituito(porta) {
  const server = http.createServer((req, res) => {
    const rotta = decodeURIComponent(String(req.url).split('?')[0]);
    let file = path.join(RADICE, rotta === '/' ? 'index.html' : rotta);
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(RADICE) || !fs.existsSync(file)) { res.writeHead(404); res.end('non trovato'); return; }
    const estensione = path.extname(file);
    const tipo = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' }[estensione] || 'application/octet-stream';
    let corpo = fs.readFileSync(file);
    if (['.js', '.html'].includes(estensione) && !/[\\/]vendor[\\/]/.test(file)) corpo = Buffer.from(sostituisci(corpo.toString('utf8')));
    res.writeHead(200, { 'Content-Type': tipo });
    res.end(corpo);
  });
  return new Promise(r => server.listen(porta, '127.0.0.1', () => r({ indirizzo: `http://127.0.0.1:${porta}`, chiudi: () => new Promise(x => server.close(x)) })));
}

const CONTROLLO_VERO = ({ nomi, sigle }) => {
  const testo = document.body.innerText + ' ' + [...document.querySelectorAll('option')].map(o => o.textContent).join(' ');
  const trovati = [];
  for (const n of nomi) if (testo.includes(n)) trovati.push(n);
  for (const s of sigle) if (new RegExp(`(^|[^A-Za-z0-9.])${s.replace(/\./g, '[.]')}([^A-Za-z0-9]|$)`).test(testo)) trovati.push(s);
  return trovati;
};

const PERSONE = [
  { nome: 'Mario Rossi', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto', 'segnalazioni', 'stato-fatture', 'magazzino'], ruoli: ['firma', 'amministra'] },
];

async function main() {
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const app = await avviaStaticoSostituito(PORTA);
  const flow = await aiuto.avviaFlow(PORTA + 1);
  const browser = await aiuto.apriBrowser();
  const imp = f => import(pathToFileURL(path.join(RADICE, 'funzioni', f)).href);
  const idMod = await imp('src/identita.js');
  const { creaAccesso } = await imp('src/accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
  const { creaListeMagazzino } = await imp('src/liste-magazzino.js');
  const { creaMagazzino } = await imp('src/magazzino.js');
  const { creaListeMagazzinoFinte, datiInventati } = await imp('collaudi/liste-magazzino-finte.js');
  // Le commesse dei dati finti sono già le sigle sostituite: a video non
  // compare mai una sigla vera.
  const finte = creaListeMagazzinoFinte({ dati: datiInventati({ commesse: ['CED', 'DUN2', 'BOS'], ordini: 5, bolle: 7, carichi: 9 }) });
  const liste = creaListeMagazzino({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, attendi: async () => {} });
  let orologio = Date.UTC(2026, 11, 10, 9, 0, 0);
  let identita;
  let acc;
  let magVero;
  let magFinto;
  const nuovoServer = () => {
    identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    acc = creaAccesso({ identita, token: TOKEN });
    magVero = creaMagazzino({ identita, liste, token: TOKEN });
    magFinto = creaMagazzino({ identita, liste, token: TOKEN, ora: () => orologio });
  };
  flow.stato.risposte = async (dati, _n, url) => {
    if (url.startsWith('/magazzino')) return (dati && dati.azione === 'arrivato' ? magFinto : magVero).gestisci(dati);
    if (url.startsWith('/accesso')) return acc.gestisci(dati);
    if (url.startsWith('/segnalazioni-elenco')) return { stato: 200, corpo: { esito: 'ok', modalita: 'elenco', segnalazioni: [] } };
    return 200;
  };

  const elenco = [];
  let errori = 0;
  const salva = async (t, nome, tema, w, h) => {
    await t.pagina.waitForTimeout(300);
    const trovati = await t.pagina.evaluate(CONTROLLO_VERO, { nomi: [...operatoriVeri, ...viaVera], sigle: VERI_SIGLE });
    if (trovati.length) throw new Error(`«${nome}»: compare dato vero a video: ${trovati.join(', ')}`);
    const file = `${nome}-${tema}-${w}x${h}.png`;
    await t.pagina.screenshot({ path: path.join(DESTINAZIONE, file), fullPage: true });
    elenco.push(file);
  };
  const vai = async (t, rotta, selettore) => {
    await t.pagina.goto(app.indirizzo + '/index.html' + rotta);
    await t.pagina.reload();
    await t.pagina.waitForSelector(selettore, { timeout: 20000 });
    await t.pagina.waitForTimeout(400);
  };

  try {
    for (const tema of ['chiaro', 'scuro']) {
      for (const [w, h, mobile] of [[390, 844, true], [1536, 864, false]]) {
        nuovoServer();
        const dove = mobile ? 'telefono' : 'pc';
        const t = await aiuto.nuovoTelefono(browser, mobile
          ? { colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h } }
          : { colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h }, isMobile: false, hasTouch: false });
        await aiuto.configura(t.pagina, app.indirizzo, { app: { autore: 'Mario Rossi' } });
        await t.pagina.evaluate(({ segn, scelta }) => {
          localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
          window.temaApp.imposta(scelta);
        }, { segn: { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN }, scelta: tema });
        const impronta = await t.pagina.evaluate(async () => {
          const a = await import('./core/accesso.js');
          const { idDispositivo } = await import('./core/dispositivo.js');
          await a.chiamaAccesso('chiedi', { nome: 'Dispositivo di prova', tipo: 'pc', idDispositivo: await idDispositivo() });
          return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
        });
        const persona = (await identita.elencoPersone())[0].id;
        await identita.dispositivi.sposta(await identita.dispositivo(impronta), 'abilitati', { Abilitato: new Date().toISOString(), Persona: persona });
        await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());

        await vai(t, '#/magazzino', '.mg-riga .mg-sec');
        await salva(t, `01-${dove}-magazzino-cantieri`, tema, w, h);
        await vai(t, '#/magazzino/CED/bolle', mobile ? '.mg-righe .mg-riga' : '.mg-tabella tbody tr');
        await salva(t, `02-${dove}-magazzino-bolle`, tema, w, h);
        await vai(t, '#/magazzino/CED/ordini', mobile ? '.mg-riga-ordine' : '.mg-ordini-pc tbody tr');
        if (mobile) await t.pagina.click('.mg-riga-ordine');
        await salva(t, `03-${dove}-magazzino-ordini`, tema, w, h);
        orologio = Date.UTC(2026, 11, 10, 9, 0, 0);
        await vai(t, '#/magazzino/CED/arrivato', mobile ? '.mg-righe .mg-riga' : '.mg-tabella tbody tr');
        await salva(t, `04-${dove}-magazzino-arrivato`, tema, w, h);
        orologio = Date.UTC(2026, 11, 9, 10, 0, 0);
        await vai(t, '#/magazzino/CED/arrivato', '.mg-vuoto');
        await salva(t, `05-${dove}-magazzino-arrivato-prima`, tema, w, h);
        orologio = Date.UTC(2026, 11, 10, 9, 0, 0);
        await t.pagina.evaluate(() => { location.hash = '#/magazzino/CED/ordini'; });
        await t.pagina.waitForSelector(mobile ? '.mg-riga-ordine' : '.mg-ordini-pc tbody tr', { timeout: 20000 });
        finte.stato.troppe = 2;
        await t.pagina.evaluate(() => { location.hash = '#/magazzino/CED/bolle'; });
        await t.pagina.waitForSelector('.mg-avviso', { timeout: 20000 });
        await salva(t, `06-${dove}-magazzino-elenco-non-aggiornato`, tema, w, h);
        finte.stato.troppe = 0;
        errori += t.errori.filter(e => !/status of 503/.test(e)).length;
        await t.contesto.close();
      }
    }
  } finally {
    await browser.close();
    await app.chiudi();
    await flow.chiudi();
  }
  console.log(`${elenco.length} schermate in ${DESTINAZIONE}; errori in console: ${errori}`);
  fs.writeFileSync(path.join(DESTINAZIONE, 'elenco.txt'), elenco.sort().join('\n') + '\n');
}

main().catch(e => { console.error(e); process.exit(1); });
