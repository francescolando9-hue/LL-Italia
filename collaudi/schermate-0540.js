// Schermate della 0.54.0 per il Designer: da PC, a 1536, 1920 e 2560, chiaro e
// scuro — Home con e senza «Tocca a te», Stato fatture (fascia, tabella,
// ordinata per importo). Copia di schermate-0520.js: stessi dati inventati,
// stessa funzione VERA dello Stato fatture sulla lista finta, stesso controllo.
//
// NON è un collaudo (il nome non comincia con due cifre: esegui.js non lo
// lancia). Si usa a mano:
//   DESTINAZIONE=<cartella> node collaudi/schermate-0540.js
// La cartella di destinazione arriva da fuori perché i percorsi del server
// interno non stanno nel repository.
//
// Dati: solo INVENTATI. L'anagrafica vera (operatori, cantieri, sigle delle
// commesse) non entra nelle schermate: il server statico qui sotto la sostituisce
// nel testo che manda al browser, e il repository non si tocca. Dopo ogni
// schermata si rilegge la pagina e si ferma tutto se compare un nome o una sigla
// veri (o la sigla ALB, che è una commessa vera). Le foto sono disegni generati
// senza testo.
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');
const aiuto = require('./aiuto');
const { conExif } = require('./exif-finto');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const RADICE = path.join(__dirname, '..');
const TOKEN = 'LLI-SEGN-schermate';

// --- Sostituzioni: sigle, etichette e nomi veri → inventati ----------------------------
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
const IO = 'Mario Rossi';
const ADMIN = 'Carlo Moretti';
const ALTRO = 'Luca Bianchi';

const operatoriVeri = (() => {
  const t = fs.readFileSync(path.join(RADICE, 'core', 'operatori.js'), 'utf8');
  return [...t.matchAll(/^\s*'([A-Z][^']+)',?\s*$/gm)].map(m => m[1]);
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

// --- Dati inventati -------------------------------------------------------------------
const giorniFa = n => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const due = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}${due(d.getMonth() + 1)}${due(d.getDate())}100000`;
};
let progressivo = 0;
function segnalazione(commessa, unita, titolo, giorni, campi = {}) {
  progressivo += 1;
  return {
    id: progressivo, idSegnalazione: `00000000-0000-4000-8000-${String(progressivo).padStart(12, '0')}`,
    titolo, commessa, ambito: 'Alloggio', piano: '', unita, parteComune: '', testo: `${titolo}: da verificare in cantiere.`,
    apertaDa: ALTRO, apertaIl: giorniFa(giorni), stato: 'Aperta', toccaA: IO,
    ultimoIntervento: giorniFa(giorni), ultimoOperatore: ALTRO, ultimaNota: '',
    chiusaDa: '', chiusaIl: '', numeroFoto: 0, ...campi,
  };
}
const TUTTE = [
  segnalazione('BOS', '2A', 'Rubinetto cucina', 0),
  segnalazione('CED', '7B', 'Maniglia porta finestra', 1),
  segnalazione('DUN1', '3C', 'Crepa intonaco bagno', 4),
  segnalazione('CED', '4A', 'Scarico doccia lento', 9),
  segnalazione('BOS', '1B', 'Presa salone', 2),
  segnalazione('CED', '5C', 'Battiscopa staccato', 12, { toccaA: ALTRO }),
  segnalazione('FAG', '', 'Chiusino da sistemare', 3, { toccaA: ALTRO, ambito: 'Parti comuni', parteComune: 'Cortile' }),
];
// Nessuna che tocchi a chi usa l'app: la Home da PC col riquadro piccolo.
const DI_ALTRI = [
  segnalazione('CED', '5C', 'Battiscopa staccato', 12, { toccaA: ALTRO }),
  segnalazione('BOS', '2A', 'Rubinetto cucina', 1, { toccaA: ALTRO }),
  segnalazione('FAG', '', 'Chiusino da sistemare', 3, { toccaA: ALTRO, ambito: 'Parti comuni', parteComune: 'Cortile' }),
];
const FORNITORI = ['Alfa Laterizi Srl', 'Beta Impianti Srl', 'Gamma Serramenti Snc', 'Delta Noleggi Spa', 'Epsilon Ferramenta Srl', 'Zeta Calcestruzzi Srl', 'Eta Isolamenti Srl'];
// La nota di credito (indice 3) ha l'importo negativo.
const IMPORTI = [4180.5, 9720, -142.8, -612.35, 1250, 87.9, 15300.2];
// Tutti i valori della 0.52.0, più la parola vecchia «Autorizzata, non ancora
// pagata» che la lista scrive finché il giro delle Fatture non cambia: si vede
// come appare nel passaggio. Ogni commessa ha un giro intero di stati.
const STATI = [
  'Pagata', 'Autorizzata, ancora da pagare', 'Da pagare', 'Scaduta', 'Scaduta, autorizzata',
  'Fuori da Matrix', 'Chiedere a Contabilità', 'Nota di credito', 'Autorizzata, non ancora pagata',
];
function righeStato() {
  const commesse = ['CED', 'BOS', 'DUN1', 'FAG'];
  const n = STATI.length;
  return Array.from({ length: 72 }, (_, i) => {
    const giorno = new Date(Date.UTC(2026, 9, 1 + (i * 3) % 60, 12));
    const stato = STATI[i % n];
    const commessa = commesse[Math.floor(i / n) % 4];
    const scadenza = new Date(giorno.getTime() + (stato.startsWith('Scaduta') ? 30 : 75) * 86400000);
    return {
      ID: i + 1, Title: FORNITORI[i % 7], Numero: `${100 + i}/A`, DataFattura: giorno.toISOString().replace('.000Z', 'Z'),
      Commessa: commessa, Commesse: commessa, Societa: 'Società di prova', Totale: IMPORTI[i % 7], Stato: stato,
      Scadenza: scadenza.toISOString().replace('.000Z', 'Z'),
      PagataIl: stato === 'Pagata' ? new Date(Math.min(giorno.getTime() + 30 * 86400000, Date.UTC(2026, 11, 1, 12))).toISOString().replace('.000Z', 'Z') : null,
      // Collegamento inventato a una copia leggibile, come la colonna vera
      // («collegamento», `{ Description, Url }`); una riga su tre senza, per
      // vedere la riga senza pulsante.
      StatoMatrix: '', Fattura: i % 3 === 2 ? null : { Description: 'Apri PDF', Url: `https://esempio.invalid/fatture/prova-${100 + i}.pdf` },
      Chiave: `chiave-${i + 1}`,
    };
  });
}

// --- Foto generata: nessun testo --------------------------------------------------------
async function creaFoto(browser, nome) {
  const file = path.join(os.tmpdir(), nome);
  const p = await browser.newPage();
  const dati = await p.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 900;
    const x = c.getContext('2d');
    const cielo = x.createLinearGradient(0, 0, 0, 500);
    cielo.addColorStop(0, '#9ec5e8'); cielo.addColorStop(1, '#dbe9f4');
    x.fillStyle = cielo; x.fillRect(0, 0, 1200, 900);
    x.fillStyle = '#8a8f94'; x.fillRect(0, 620, 1200, 280);
    x.fillStyle = '#b9a58a'; x.fillRect(180, 240, 560, 400);
    x.fillStyle = '#6f6a62'; x.fillRect(180, 240, 560, 36);
    for (let r = 0; r < 3; r += 1) for (let k = 0; k < 4; k += 1) { x.fillStyle = '#5d7a91'; x.fillRect(220 + k * 130, 310 + r * 105, 80, 70); }
    x.fillStyle = '#e0a526'; x.fillRect(840, 180, 18, 440); x.fillRect(780, 180, 280, 16);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  });
  await p.close();
  // Data di scatto finta (oggi): senza, la Foto chiede cosa farne.
  const oggi = new Date();
  const due = x => String(x).padStart(2, '0');
  const data = `${oggi.getFullYear()}:${due(oggi.getMonth() + 1)}:${due(oggi.getDate())} 09:12:00`;
  fs.writeFileSync(file, conExif(Buffer.from(dati, 'base64'), { data, offset: '+01:00' }));
  return file;
}

// --- Controllo: nulla di vero a video ---------------------------------------------------
// Dalla 0.54.0 anche le vie vere: lette da core/cantieri.js (la sostituzione
// usa una tabella scritta qui; se un'etichetta cambia lì, la via vera passerebbe
// senza che nulla si fermi — rilievo del revisore).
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

// L'elenco che il flow finto restituisce a chi lo chiede: quello del telefono
// appena preparato (i telefoni si preparano uno alla volta).
let elencoCorrente = TUTTE;
async function telefono(browser, app, flow, { tema, w, h, segnalazioni = TUTTE, autore = IO, conFlow = true }) {
  // Un PC: niente emulazione del telefono.
  const t = await aiuto.nuovoTelefono(browser, { colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h }, isMobile: false, hasTouch: false });
  t.pagina.on('pageerror', e => process.env.PE && console.log('PAGEERROR', t.pagina.url(), String(e.stack || '').replace(/\s+/g, ' ').slice(0, 300)));
  await aiuto.configura(t.pagina, app.indirizzo, {
    app: { autore },
    bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
    foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 10, limiteMB: 20 },
  });
  elencoCorrente = segnalazioni;
  const segn = conFlow
    ? { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN }
    : { endpoint: 'http://127.0.0.1:9/segnalazioni-ricevitore', endpointElenco: 'http://127.0.0.1:9/segnalazioni-elenco', token: 'PROVA' };
  await t.pagina.evaluate(({ elenco, scelta, segn }) => {
    localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    localStorage.setItem('llitalia.segnalazioni.elenco', JSON.stringify({ lettoIl: Date.now(), segnalazioni: elenco }));
    window.temaApp.imposta(scelta);
  }, { elenco: segnalazioni, scelta: tema, segn });
  return t;
}

async function main() {
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const app = await avviaStaticoSostituito(8143);
  const flow = await aiuto.avviaFlow(8144);
  const browser = await aiuto.apriBrowser();
  const imp = f => import(pathToFileURL(path.join(RADICE, 'funzioni', f)).href);
  const sfMod = await imp('src/stato-fatture.js');
  const { creaTelefoniInMemoria } = await imp('src/tabelle.js');
  const { creaListaStatoFatture } = await imp('src/lista-stato-fatture.js');
  const { creaListaFinta } = await imp('collaudi/lista-finta.js');
  const regole = await imp('src/regole.js');
  const { creaMemoria } = await imp('src/memoria.js');
  const archivio = creaMemoria();
  const finta = creaListaFinta({ righe: righeStato() });
  finta.stato.descrizione = 'Estratto dal controllo fatture, non è la fonte. Stato dei pagamenti letto il 02/12/2026 16:08; lista aggiornata il 02/12/2026 21:00. Per correzioni: ufficio di prova.';
  const lista = creaListaStatoFatture({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finta.chiama });
  const telefoni = creaTelefoniInMemoria();
  const nonce = sfMod.creaNonceVisti();
  let amministratori = [];
  const crea = () => sfMod.creaStatoFatture({ telefoni, lista, token: TOKEN, amministratori, nonce, registra: () => {}, accesso: () => {} });
  let sf = crea();
  const rispondi = async (dati, _n, url) => {
    if (url.startsWith('/stato-fatture')) return sf.gestisci(dati);
    if (url.startsWith('/segnalazioni-elenco') && dati && !dati.idSegnalazione && dati.storico === undefined && dati.foto === undefined) return { stato: 200, corpo: { esito: 'ok', modalita: 'elenco', segnalazioni: elencoCorrente } };
    // Bolle e foto: il flow di ricezione risponde 200, come quello vero.
    if (!url.startsWith('/segnalazioni')) return 200;
    return regole.leggi(dati, archivio, { token: TOKEN });
  };
  flow.stato.risposte = rispondi;

  const elenco = [];
  let errori = 0;
  const testiErrori = new Set();
  const raccogli = t => { errori += t.errori.length; t.errori.forEach(e => testiErrori.add(e.slice(0, 160))); };
  const salva = async (t, nome, tema, w, h, { pagina = true } = {}) => {
    const trovati = await t.pagina.evaluate(CONTROLLO_VERO, { nomi: [...operatoriVeri, ...viaVera], sigle: VERI_SIGLE });
    if (trovati.length) throw new Error(`«${nome}»: compare dato vero a video: ${trovati.join(', ')}`);
    const file = `${nome}-${tema}-${w}x${h}.png`;
    await t.pagina.screenshot({ path: path.join(DESTINAZIONE, file), fullPage: pagina });
    elenco.push(file);
  };
  const vai = async (t, rotta, selettore = '#vista > *') => {
    await t.pagina.goto(app.indirizzo + '/index.html' + rotta);
    await t.pagina.waitForSelector(selettore, { state: 'attached', timeout: 20000 });
    await t.pagina.waitForTimeout(400);
  };

  try {
    for (const tema of ['chiaro', 'scuro']) {
      for (const [w, h] of [[1536, 864], [1920, 1080], [2560, 1440]]) {
        const base = { tema, w, h };
        // Le pagine da PC scorrono dentro la vista: si fotografa la finestra.
        const finestra = { pagina: false };
        // --- Home con «Tocca a te» e «Aperte nei tuoi cantieri» ---
        const A = await telefono(browser, app, flow, { ...base, autore: IO, conFlow: true, segnalazioni: TUTTE });
        await vai(A, '#/home', '#tocca-a-te');
        await A.pagina.waitForSelector('#aperte-nei-cantieri');
        await salva(A, '01-home-tocca-a-te', tema, w, h, finestra);
        // --- Home senza niente che tocchi a te ---
        elencoCorrente = DI_ALTRI;
        await A.pagina.evaluate(e => localStorage.setItem('llitalia.segnalazioni.elenco', JSON.stringify({ lettoIl: Date.now(), segnalazioni: e })), DI_ALTRI);
        // Stesso indirizzo: goto non ricarica, si ricarica a mano.
        await A.pagina.reload();
        await A.pagina.waitForSelector('#tocca-a-te-vuoto', { timeout: 20000 });
        await A.pagina.waitForTimeout(400);
        await salva(A, '02-home-niente-tocca-a-te', tema, w, h, finestra);
        elencoCorrente = TUTTE;
        await A.pagina.evaluate(e => localStorage.setItem('llitalia.segnalazioni.elenco', JSON.stringify({ lettoIl: Date.now(), segnalazioni: e })), TUTTE);

        // --- Stato fatture: il telefono chiede l'accesso ed è l'amministratore, quindi abilitato ---
        telefoni.righe.clear();
        amministratori = [];
        sf = crea();
        await vai(A, '#/stato-fatture', '#sf-chiedi');
        await A.pagina.selectOption('#sf-nome', IO);
        await A.pagina.click('#sf-chiedi');
        await A.pagina.waitForSelector('#sf-qr svg', { timeout: 20000 });
        amministratori = [(await A.pagina.$eval('#sf-qr', e => e.dataset.contenuto)).split(':')[1]];
        sf = crea();
        await A.pagina.click('#sf-controlla');
        await A.pagina.waitForSelector('#sf-ricerca .sf-pc-fila', { timeout: 20000 });
        // La barra laterale si ridisegna al cambio di pagina: come chi riapre l'app
        // già abilitato, si passa dalla Home e si torna.
        await vai(A, '#/home', '#tocca-a-te');
        await vai(A, '#/stato-fatture', '#sf-ricerca .sf-pc-fila');
        await salva(A, '03-stato-fatture-ricerca', tema, w, h, finestra);
        await A.pagina.selectOption('#sf-cantiere', 'CED');
        await A.pagina.click('#sf-cerca');
        await A.pagina.waitForSelector('#sf-elenco tr', { timeout: 20000 });
        await A.pagina.waitForTimeout(300);
        await salva(A, '04-stato-fatture-tabella', tema, w, h, finestra);
        await A.pagina.click('.sf-ordina[data-colonna="totale"]');
        await A.pagina.waitForTimeout(300);
        await salva(A, '05-stato-fatture-ordinata-per-importo', tema, w, h, finestra);
        // In fondo alla tabella: «Altre» e la data della lista.
        await A.pagina.evaluate(() => { const v = document.querySelector('#vista'); v.scrollTop = v.scrollHeight; });
        await A.pagina.waitForTimeout(300);
        await salva(A, '06-stato-fatture-in-fondo', tema, w, h, finestra);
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
  fs.writeFileSync(path.join(DESTINAZIONE, 'elenco.txt'), elenco.join('\n') + '\n');
}

main().catch(e => { console.error(e); process.exit(1); });
