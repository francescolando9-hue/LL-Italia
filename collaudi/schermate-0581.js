// Schermate della 0.58.1 per il Responsabile e il Designer: il filtro «Stato»
// dello Stato fatture con sei scelte (Francesco, 08/12/2026, «Quattro più note
// credito») e i risultati di «Scaduta», che comprendono anche «Scaduta,
// autorizzata», dopo «Altre». Telefono 390 e PC 1536, chiaro e scuro.
//
//   01 la ricerca col menù «Stato» in vista. Un menù nativo aperto non si
//      fotografa: per la schermata il menù si mostra come elenco (`size`), con
//      le stesse voci nello stesso ordine; nell'app resta un menù.
//   02 i risultati di «Scaduta» dopo «Altre» (telefono a schede, PC a tabella),
//      con le due parole, pagina intera.
//
// NON è un collaudo (il nome non comincia con due cifre: esegui.js non lo
// lancia). Si usa a mano:
//   DESTINAZIONE=<cartella> node collaudi/schermate-0581.js
//
// Dati: solo INVENTATI. La funzione dello Stato fatture è quella VERA, sulla
// lista finta con righe inventate; nomi e sigle veri sostituiti nel codice
// servito, come in schermate-0580.js, e il controllo dei dati veri prima di
// ogni schermata.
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

// --- Righe inventate: tutti i dieci valori della lista, a giro.
const FORNITORI = ['Alfa Laterizi Srl', 'Beta Impianti Srl', 'Gamma Serramenti Snc', 'Delta Noleggi Spa', 'Epsilon Ferramenta Srl', 'Zeta Calcestruzzi Srl', 'Eta Isolamenti Srl'];
const IMPORTI = [4180.5, 9720, 142.8, 612.35, 1250, 87.9, 15300.2];
const VALORI = ['Pagata', 'Autorizzata, ancora da pagare', 'Da pagare', 'Scaduta', 'Scaduta, autorizzata',
  'Nota di credito', 'Annullata', 'Nulla da pagare', 'Fuori da Matrix', 'Chiedere a Contabilità'];
function righeStato() {
  const commesse = ['CED', 'BOS', 'DUN1', 'FAG'];
  return Array.from({ length: 400 }, (_, i) => {
    const giorno = new Date(Date.UTC(2026, 5, 1 + (i * 7) % 180, 12));
    const stato = VALORI[i % VALORI.length];
    const scadenza = new Date(giorno.getTime() + (stato.startsWith('Scaduta') ? 30 : 75) * 86400000);
    return {
      ID: i + 1, Title: FORNITORI[i % 7], Numero: `${100 + i}/A`, DataFattura: giorno.toISOString().replace('.000Z', 'Z'),
      Commessa: commesse[i % 4], Commesse: commesse[i % 4], Societa: 'Società di prova',
      Totale: stato === 'Nota di credito' ? -IMPORTI[i % 7] : IMPORTI[i % 7], Stato: stato,
      Scadenza: scadenza.toISOString().replace('.000Z', 'Z'),
      PagataIl: stato === 'Pagata' ? new Date(giorno.getTime() + 30 * 86400000).toISOString().replace('.000Z', 'Z') : null,
      StatoMatrix: '', Fattura: i % 3 === 2 ? null : { Description: 'Apri PDF', Url: `https://esempio.sharepoint.com/sites/Prova/CopieLeggibiliFatture/Prova/2026/prova-${100 + i}.pdf` },
      Chiave: `chiave-${i + 1}`,
    };
  });
}

async function dispositivo(browser, app, flow, { tema, w, h, mobile, autore = IO }) {
  const t = await aiuto.nuovoTelefono(browser, mobile
    ? { colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h }, userAgent: 'Mozilla/5.0 (Linux; Android 14; Telefono di prova) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' }
    : { colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h }, isMobile: false, hasTouch: false });
  await aiuto.configura(t.pagina, app.indirizzo, {
    app: { autore },
    bolle: { endpoint: flow.endpoint('flow-bolle-esempio'), token: 'PROVA', conservaUltime: 20 },
    foto: { endpoint: flow.endpoint('flow-foto-esempio'), token: 'PROVA', conservaUltime: 10, limiteMB: 20 },
  });
  await t.pagina.evaluate(({ segn, scelta }) => {
    localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    localStorage.setItem('llitalia.segnalazioni.elenco', JSON.stringify({ lettoIl: Date.now(), segnalazioni: [] }));
    window.temaApp.imposta(scelta);
  }, { segn: { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN }, scelta: tema });
  return t;
}

async function main() {
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const app = await avviaStaticoSostituito(8165);
  const flow = await aiuto.avviaFlow(8166);
  const browser = await aiuto.apriBrowser();
  const imp = f => import(pathToFileURL(path.join(RADICE, 'funzioni', f)).href);
  const idMod = await imp('src/identita.js');
  const sfMod = await imp('src/stato-fatture.js');
  const { creaAccesso } = await imp('src/accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
  const { creaListaStatoFatture } = await imp('src/lista-stato-fatture.js');
  const { creaListaFinta } = await imp('collaudi/lista-finta.js');
  const regole = await imp('src/regole.js');
  const { creaMemoria } = await imp('src/memoria.js');

  const finta = creaListaFinta({ righe: righeStato() });
  finta.stato.descrizione = 'Estratto di prova, non è la fonte. Stato letto il 08/12/2026 16:08; lista aggiornata il 08/12/2026 21:00.';
  const lista = creaListaStatoFatture({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finta.chiama });
  let acc = null;
  let sf = null;
  let identita = null;
  const nuovoServer = () => {
    const telefoni = creaTelefoniInMemoria();
    const nonce = sfMod.creaNonceVisti();
    identita = idMod.creaIdentita({
      dispositivi: telefoni, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), nonce,
      personeIniziali: PERSONE_INVENTATE,
    });
    acc = creaAccesso({ identita, token: TOKEN });
    sf = sfMod.creaStatoFatture({ telefoni, identita, lista, token: TOKEN, nonce, registra: () => {}, accesso: () => {} });
  };
  const archivio = creaMemoria();
  flow.stato.risposte = async (dati, _n, url) => {
    if (url.startsWith('/stato-fatture')) return sf.gestisci(dati);
    if (url.startsWith('/accesso')) return acc.gestisci(dati);
    if (url.startsWith('/segnalazioni-elenco') && dati && !dati.idSegnalazione && dati.storico === undefined && dati.foto === undefined) return { stato: 200, corpo: { esito: 'ok', modalita: 'elenco', segnalazioni: [] } };
    if (!url.startsWith('/segnalazioni')) return 200;
    return regole.leggi(dati, archivio, { token: TOKEN, identita });
  };

  const elenco = [];
  let errori = 0;
  const testiErrori = new Set();
  const raccogli = t => { errori += t.errori.length; t.errori.forEach(e => testiErrori.add(e.slice(0, 160))); };
  const salva = async (t, nome, tema, w, h) => {
    await t.pagina.waitForTimeout(300);
    const trovati = await t.pagina.evaluate(CONTROLLO_VERO, { nomi: [...operatoriVeri, ...viaVera], sigle: VERI_SIGLE });
    if (trovati.length) throw new Error(`«${nome}»: compare dato vero a video: ${trovati.join(', ')}`);
    const file = `${nome}-${tema}-${w}x${h}.png`;
    await t.pagina.screenshot({ path: path.join(DESTINAZIONE, file), fullPage: true });
    elenco.push(file);
  };
  const vai = async (t, rotta, selettore = '#vista > *') => {
    await t.pagina.goto(app.indirizzo + '/index.html' + rotta);
    await t.pagina.reload();
    await t.pagina.waitForSelector(selettore, { timeout: 20000 });
    await t.pagina.waitForTimeout(400);
  };
  const ATTESE = ['Da pagare', 'Autorizzata, ancora da pagare', 'Scaduta', 'Pagata', 'Nota di credito'];

  try {
    for (const tema of ['chiaro', 'scuro']) {
      for (const [w, h, mobile] of [[390, 844, true], [1536, 864, false]]) {
        nuovoServer();
        const dove = mobile ? 'telefono' : 'pc';
        // Mario Rossi: registrato, assegnato, con lo Stato fatture acceso.
        const A = await dispositivo(browser, app, flow, { tema, w, h, mobile, autore: IO });
        await vai(A, '#/registrazione', '#reg-chiedi');
        await A.pagina.fill('#reg-nome', mobile ? 'Telefono di Mario' : 'PC di Mario');
        await A.pagina.click('#reg-chiedi');
        await A.pagina.waitForSelector('#reg-qr svg', { timeout: 20000 });
        const impA = await A.pagina.evaluate(async () => (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta);
        identita.scorta.add(impA);
        await A.pagina.evaluate(async p => (await import('./core/accesso.js')).chiamaAccesso('assegna', p), { dispositivo: impA, persona: idPersona(IO) });
        await A.pagina.evaluate(async () => (await import('./core/accesso.js')).ricontrollaAccesso({ forza: true }));
        const fila = mobile ? '#sf-ricerca #sf-cerca' : '#sf-ricerca .sf-pc-fila';
        await vai(A, '#/stato-fatture', fila);
        const voci = await A.pagina.$$eval('#sf-stato option', o => o.map(x => x.value).filter(Boolean));
        if (JSON.stringify(voci) !== JSON.stringify(ATTESE)) throw new Error(`menù inatteso: ${JSON.stringify(voci)}`);
        // 01: il menù in vista, come elenco con tutte le voci (solo per la schermata).
        await A.pagina.selectOption('#sf-stato', 'Scaduta');
        await A.pagina.$eval('#sf-stato', s => { s.size = s.options.length; s.style.height = 'auto'; s.style.overflow = 'hidden'; });
        await salva(A, `01-${dove}-menu-stato`, tema, w, h);
        await A.pagina.$eval('#sf-stato', s => { s.removeAttribute('size'); s.style.height = ''; s.style.overflow = ''; });
        // 02: «Scaduta» e poi «Altre».
        await A.pagina.click('#sf-cerca');
        await A.pagina.waitForSelector(mobile ? '#sf-elenco .sf-riga' : '#sf-elenco tr', { timeout: 20000 });
        await A.pagina.click('#sf-altre');
        await A.pagina.waitForFunction(m => document.querySelectorAll(m ? '#sf-elenco .sf-riga' : '#sf-elenco tr').length > 50, mobile, { timeout: 20000 });
        const parole = await A.pagina.$$eval('#sf-elenco .sf-stato', s => [...new Set(s.map(x => x.textContent.trim()))].sort());
        if (JSON.stringify(parole) !== JSON.stringify(['Scaduta', 'Scaduta, autorizzata'])) throw new Error(`stati inattesi: ${JSON.stringify(parole)}`);
        // In cima: da PC scorre il riquadro della vista, non la finestra.
        await A.pagina.evaluate(() => { window.scrollTo(0, 0); for (const e of document.querySelectorAll('#vista, #vista *')) if (e.scrollTop) e.scrollTop = 0; });
        await salva(A, `02-${dove}-scaduta-dopo-altre`, tema, w, h);
        raccogli(A);
        await A.contesto.close();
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
