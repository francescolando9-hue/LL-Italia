// Schermate della 0.59.0 per il Responsabile e il Designer (consegna dell'08/12/2026,
// punti 1, 2 e 3). Telefono 390 e PC 1536, chiaro e scuro.
//
//   01 QR completo su un dispositivo registrato: Bolle e Foto non cambiano;
//   02 QR con le sole Bolle e Foto sul registrato: «Niente da configurare»;
//   03 vecchio link delle bolle sul registrato: «Bolle già collegate»;
//   04 registrazione col server fermo: frase breve senza codice a video;
//   06, 07 impostazioni di Bolle e Foto col flow diretto, «Dati tecnici» aperto:
//      righe d'aiuto corte sotto Endpoint e Token;
//   08 impostazioni di Bolle sul registrato: campo di riserva e la sua riga.
//
// NON è un collaudo (il nome non comincia con due cifre: esegui.js non lo
// lancia). Si usa a mano:
//   DESTINAZIONE=<cartella> node collaudi/schermate-0590.js
//
// Dati: solo INVENTATI. Le funzioni dell'identità sono quelle VERE su tabelle in
// memoria; nomi e sigle veri sostituiti nel codice servito, come in
// schermate-0581.js, e il controllo dei dati veri prima di ogni schermata.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');
const aiuto = require('./aiuto');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const RADICE = path.join(__dirname, '..');
const TOKEN = 'LLI-SEGN-schermate';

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
const NOMI_INVENTATI = [
  'Carlo Moretti', 'Marco Verdi', 'Luca Bianchi', 'Giorgio Neri', 'Stefano Gallo', 'Fabio Costa', 'Mario Rossi',
  'Piero Conti', 'Sergio Riva', 'Dario Fontana', 'Enrico Longo', 'Nicola Greco', 'Walter Serra',
];
const ADMIN = 'Carlo Moretti';
const IO = 'Mario Rossi';

const operatoriVeri = (() => {
  const t = fs.readFileSync(path.join(RADICE, 'core', 'operatori.js'), 'utf8');
  return [...t.matchAll(/^\s*'([A-Z][^']+)',?\s*$/gm)].map(m => m[1]).filter(n => n !== 'Riunione');
})();
const confine = s => new RegExp(`(?<![A-Za-z0-9.])${s.replace(/\./g, '[.]')}(?![A-Za-z0-9]|[.][0-9])`, 'g');

function sostituisci(testo, file) {
  let t = testo;
  if (/[\\/]core[\\/]operatori\.js$/.test(file)) {
    t = t.replace(/export const OPERATORI = \[[\s\S]*?\];/, `export const OPERATORI = [\n${[...NOMI_INVENTATI].sort((a, b) => a.localeCompare(b, 'it')).map(n => `  '${n}',`).join('\n')}\n];`);
  }
  for (const [da, a] of ETICHETTE) t = t.split(da).join(a);
  for (const [da, a] of SIGLE) t = t.replace(confine(da), a);
  operatoriVeri.forEach((n, i) => { t = t.split(n).join(NOMI_INVENTATI[i % NOMI_INVENTATI.length]); });
  return t.replace(/\bFrancesco\b/g, 'Carlo').replace(/\bMaurizio\b/g, 'Marco');
}

function avviaStaticoSostituito(porta) {
  const server = http.createServer((req, res) => {
    const rotta = decodeURIComponent(String(req.url).split('?')[0]);
    let file = path.join(RADICE, rotta === '/' ? 'index.html' : rotta);
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(RADICE) || !fs.existsSync(file)) { res.writeHead(404); res.end('non trovato'); return; }
    const estensione = path.extname(file);
    const tipo = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' }[estensione] || 'application/octet-stream';
    let corpo = fs.readFileSync(file);
    if (['.js', '.html'].includes(estensione) && !/[\\/]vendor[\\/]/.test(file)) corpo = Buffer.from(sostituisci(corpo.toString('utf8'), file));
    res.writeHead(200, { 'Content-Type': tipo });
    res.end(corpo);
  });
  return new Promise(r => server.listen(porta, '127.0.0.1', () => r({ indirizzo: `http://127.0.0.1:${porta}`, chiudi: () => new Promise(x => server.close(x)) })));
}
const COME_OGGI = ['bolle', 'foto', 'segnalazioni'];
const PERSONE_INVENTATE = [
  ...NOMI_INVENTATI.map(nome => ({
    nome, ufficio: '', tipo: 'persona',
    moduli: nome === IO ? ['bolle', 'foto', 'segnalazioni', 'stato-fatture'] : [...COME_OGGI],
    ruoli: ['firma', 'apre', 'riceve', 'todo', ...(nome === ADMIN ? ['coordina', 'amministra'] : [])],
  })),
  { nome: 'Riunione', ufficio: '', tipo: 'servizio', moduli: [...COME_OGGI], ruoli: ['apre', 'riceve'] },
];
const idPersona = nome => nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const viaVera = (() => {
  const t = fs.readFileSync(path.join(RADICE, 'core', 'cantieri.js'), 'utf8');
  return [...t.matchAll(/etichetta: '[^']*? - ([^']+)'/g)].map(m => m[1]);
})();
const CONTROLLO_VERO = ({ nomi, sigle }) => {
  const testo = document.body.innerText + ' ' + [...document.querySelectorAll('option')].map(o => o.textContent).join(' ')
    + ' ' + [...document.querySelectorAll('input,textarea')].map(i => i.value).join(' ');
  const trovati = [];
  for (const n of nomi) if (testo.includes(n)) trovati.push(n);
  for (const s of sigle) if (new RegExp(`(^|[^A-Za-z0-9.])${s.replace(/\./g, '[.]')}([^A-Za-z0-9]|$)`).test(testo)) trovati.push(s);
  return trovati;
};

async function dispositivo(browser, app, flow, { tema, w, h, mobile, autore = IO, segnalazioni = true }) {
  const t = await aiuto.nuovoTelefono(browser, mobile
    ? { colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h }, userAgent: 'Mozilla/5.0 (Linux; Android 14; Telefono di prova) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' }
    : { colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h }, isMobile: false, hasTouch: false });
  await aiuto.configura(t.pagina, app.indirizzo, {
    app: { autore },
    bolle: { endpoint: flow.endpoint('flow-bolle-esempio'), token: 'PROVA', conservaUltime: 20 },
    foto: { endpoint: flow.endpoint('flow-foto-esempio'), token: 'PROVA', conservaUltime: 10, limiteMB: 20 },
  });
  await t.pagina.evaluate(({ segn, scelta }) => {
    if (segn) {
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
      localStorage.setItem('llitalia.segnalazioni.elenco', JSON.stringify({ lettoIl: Date.now(), segnalazioni: [] }));
    } else {
      localStorage.removeItem('llitalia.segnalazioni');
    }
    window.temaApp.imposta(scelta);
  }, { segn: segnalazioni ? { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN } : null, scelta: tema });
  return t;
}

const b64 = t => Buffer.from(t, 'utf8').toString('base64url');

async function main() {
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const app = await avviaStaticoSostituito(8167);
  const flow = await aiuto.avviaFlow(8168);
  const browser = await aiuto.apriBrowser();
  const imp = f => import(pathToFileURL(path.join(RADICE, 'funzioni', f)).href);
  const idMod = await imp('src/identita.js');
  const { creaAccesso } = await imp('src/accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
  let acc = null;
  let identita = null;
  // La leva per la schermata d'errore della registrazione.
  const leva = { registrazione: '' };
  const nuovoServer = () => {
    identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
      personeIniziali: PERSONE_INVENTATE,
    });
    acc = creaAccesso({ identita, token: TOKEN });
  };
  flow.stato.risposte = async (dati, _n, url) => {
    if (url.startsWith('/accesso')) {
      if (leva.registrazione && dati && (dati.azione === 'chiedi' || dati.azione === 'accetta')) return { stato: 500, corpo: { esito: leva.registrazione } };
      return acc.gestisci(dati);
    }
    if (url.startsWith('/segnalazioni-elenco')) return { stato: 200, corpo: { esito: 'ok', modalita: 'elenco', segnalazioni: [] } };
    return 200;
  };

  const elenco = [];
  let errori = 0;
  const testiErrori = new Set();
  const raccogli = t => { errori += t.errori.length; t.errori.forEach(e => testiErrori.add(e.slice(0, 160))); };
  const salva = async (t, nome, tema, w, h) => {
    await t.pagina.waitForTimeout(300);
    const trovati = await t.pagina.evaluate(CONTROLLO_VERO, { nomi: [...operatoriVeri, ...viaVera], sigle: VERI_SIGLE });
    if (trovati.length) throw new Error(`«${nome}»: compare dato vero a video: ${trovati.join(', ')}`);
    await t.pagina.evaluate(() => { window.scrollTo(0, 0); for (const e of document.querySelectorAll('#vista, #vista *')) if (e.scrollTop) e.scrollTop = 0; });
    const file = `${nome}-${tema}-${w}x${h}.png`;
    await t.pagina.screenshot({ path: path.join(DESTINAZIONE, file), fullPage: true });
    elenco.push(file);
  };
  // I link di configurazione si aprono senza ricaricare: la pagina li toglie
  // dall'indirizzo appena letti, e un ricarico aprirebbe la home.
  const vai = async (t, rotta, selettore = '#vista > *') => {
    await t.pagina.goto(app.indirizzo + '/index.html' + rotta);
    if (!/configura/.test(rotta)) await t.pagina.reload();
    await t.pagina.waitForSelector(selettore, { timeout: 20000 });
    await t.pagina.waitForTimeout(400);
  };
  const qr = c => `#/configura-tutto?c=${b64(JSON.stringify(c))}`;
  const contenuto = {
    v: 1,
    b: { e: flow.endpoint('flow-bolle-nel-qr'), t: 'BOLLE-ESEMPIO' },
    f: { e: flow.endpoint('flow-foto-nel-qr'), t: 'FOTO-ESEMPIO' },
    s: { e: flow.endpoint('segnalazioni-ricevitore'), t: TOKEN, l: flow.endpoint('segnalazioni-elenco') },
  };
  const apriDatiTecnici = t => t.pagina.evaluate(() => { const d = document.querySelector('#dati-tecnici'); if (d) d.open = true; });

  try {
    for (const tema of ['chiaro', 'scuro']) {
      for (const [w, h, mobile] of [[390, 844, true], [1536, 864, false]]) {
        nuovoServer();
        const dove = mobile ? 'telefono' : 'pc';
        // Mario Rossi, registrato (assegnato dal gestionale).
        const A = await dispositivo(browser, app, flow, { tema, w, h, mobile, autore: IO });
        await vai(A, '#/registrazione', '#reg-chiedi');
        await A.pagina.fill('#reg-nome', mobile ? 'Telefono di Mario' : 'PC di Mario');
        await A.pagina.click('#reg-chiedi');
        await A.pagina.waitForSelector('#reg-qr svg', { timeout: 20000 });
        const impA = await A.pagina.evaluate(async () => (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta);
        identita.scorta.add(impA);
        await A.pagina.evaluate(async p => (await import('./core/accesso.js')).chiamaAccesso('assegna', p), { dispositivo: impA, persona: idPersona(IO) });
        await A.pagina.evaluate(async () => (await import('./core/accesso.js')).ricontrollaAccesso({ forza: true }));
        if (!(await A.pagina.evaluate(async () => (await import('./core/accesso.js')).registrato()))) throw new Error('A non registrato');
        // Il flow già dimenticato, come dopo il primo invio dal ponte.
        await A.pagina.evaluate(async () => { (await import('./modules/bolle/impostazioni.js')).dimenticaFlowBolle(); (await import('./modules/foto/impostazioni.js')).dimenticaFlowFoto(); });

        // 01 QR completo sul registrato.
        await vai(A, qr(contenuto), '#configura-tutto');
        if (!(await A.pagina.$('#qr-registrato'))) throw new Error('01: manca la riga del registrato');
        await salva(A, `01-${dove}-qr-completo-registrato`, tema, w, h);
        // 02 QR con le sole bolle e foto.
        await vai(A, qr({ v: 1, b: contenuto.b, f: contenuto.f }), '#configura-tutto');
        await salva(A, `02-${dove}-qr-niente-da-configurare`, tema, w, h);
        // 03 vecchio link delle bolle.
        await vai(A, `#/bolle/configura?e=${b64(flow.endpoint('flow-bolle-link'))}&t=${b64('BOLLE-LINK')}`, '#link-registrato');
        await salva(A, `03-${dove}-link-bolle-registrato`, tema, w, h);
        // 08 impostazioni delle bolle sul registrato: campo di riserva.
        await vai(A, '#/bolle/impostazioni', '#modulo-imp-bolle');
        await apriDatiTecnici(A);
        await salva(A, `08-${dove}-impostazioni-bolle-registrato`, tema, w, h);
        // L'invito per Luca Bianchi, creato da A (amministra: è di scorta).
        const link = await A.pagina.evaluate(async p => {
          const r = await (await import('./core/accesso.js')).chiamaAccesso('invita', { persona: p });
          return (await import('./core/invito.js')).linkInvito(r.invito, r.persona);
        }, idPersona('Luca Bianchi'));
        if (!link) throw new Error('invito senza link');
        raccogli(A);
        await A.contesto.close();

        // 04 registrazione con la registrazione ferma sul server.
        const B = await dispositivo(browser, app, flow, { tema, w, h, mobile, autore: 'Luca Bianchi' });
        leva.registrazione = 'errore_avvio';
        await vai(B, '#/registrazione', '#reg-chiedi');
        await B.pagina.fill('#reg-nome', mobile ? 'Telefono di Luca' : 'PC di Luca');
        await B.pagina.click('#reg-chiedi');
        await B.pagina.waitForSelector('#reg-errore', { timeout: 20000 });
        leva.registrazione = '';
        await salva(B, `04-${dove}-registrazione-errore`, tema, w, h);
        raccogli(B);
        await B.contesto.close();

        // 05 invito col server fermo: lo stesso componente, prefisso «Non registrato: ».
        const D = await dispositivo(browser, app, flow, { tema, w, h, mobile, autore: 'Luca Bianchi' });
        await D.pagina.goto(link.replace(/^https?:\/\/[^/]+/, app.indirizzo));
        await D.pagina.waitForSelector('#invito-registra', { timeout: 20000 });
        leva.registrazione = 'errore_avvio';
        await D.pagina.click('#invito-registra');
        await D.pagina.waitForSelector('#invito-errore', { timeout: 20000 });
        leva.registrazione = '';
        await salva(D, `05-${dove}-invito-errore`, tema, w, h);
        raccogli(D);
        await D.contesto.close();

        // 06, 07 impostazioni di bolle e foto su un dispositivo col flow diretto.
        const C = await dispositivo(browser, app, flow, { tema, w, h, mobile, autore: 'Luca Bianchi', segnalazioni: false });
        await vai(C, '#/bolle/impostazioni', '#modulo-imp-bolle');
        await apriDatiTecnici(C);
        await salva(C, `06-${dove}-impostazioni-bolle`, tema, w, h);
        await vai(C, '#/foto/impostazioni', '#modulo-imp-foto');
        await apriDatiTecnici(C);
        await salva(C, `07-${dove}-impostazioni-foto`, tema, w, h);
        raccogli(C);
        await C.contesto.close();
      }
    }
  } finally {
    await browser.close();
    await app.chiudi();
    await flow.chiudi();
  }
  for (const e of testiErrori) console.log('  errore:', e);
  console.log(`${elenco.length} schermate in ${DESTINAZIONE}; errori in console: ${errori}`);
  fs.writeFileSync(path.join(DESTINAZIONE, 'elenco.txt'), elenco.sort().join('\n') + '\n');
}

main().catch(e => { console.error(e); process.exit(1); });
