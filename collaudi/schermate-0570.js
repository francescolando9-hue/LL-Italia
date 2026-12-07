// Schermate della 0.57.0 per il Designer: registrazione del dispositivo e
// gestionale (specifica identità §5 e §6, grafica del 07/12/2026). Telefono 390
// e PC 1536, chiaro e scuro, pagina intera.
//
//   01 impostazioni di un dispositivo non registrato («Questo dispositivo»)
//   02 registrazione: il nome scritto, «Chiedi la registrazione»
//   03 registrazione in attesa: QR e codice
//   04 registrazione abilitata: «Fatto»
//   05 impostazioni di chi amministra: «Questo dispositivo è di …» e «Gestione»
//   06 gestionale: una richiesta in attesa, un dispositivo da assegnare, le persone
//   07 gestionale: richiesta inquadrata («Richiesta trovata»)
//   08 gestionale: una persona aperta (moduli, ruoli, dispositivi)
//   09 gestionale: «Solo dispositivi registrati» in conferma, con chi resta fuori
//
// NON è un collaudo (il nome non comincia con due cifre: esegui.js non lo
// lancia). Si usa a mano:
//   DESTINAZIONE=<cartella> node collaudi/schermate-0570.js
//
// Dati: solo INVENTATI. Le persone del server finto sono inventate (non quelle
// di funzioni/src/identita.js), i codici sono d'esempio nell'alfabeto dei
// codici («ACK234», «ACK235»: niente 0 O 1 I L 8 B), le impronte sono finte o
// del browser del collaudo. Il server servito sostituisce nomi e sigle veri,
// e prima di ogni schermata il controllo dei dati veri la ferma se ne compare uno.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');
const aiuto = require('./aiuto');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const RADICE = path.join(__dirname, '..');
const TOKEN = 'LLI-SEGN-schermate';
const CODICE = 'ACK234';
const CODICE_ALTRO = 'ACK235';

// --- Sostituzioni: sigle, etichette e nomi veri → inventati (come la 0.56.0) -----------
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
  // «Riunione» è un servizio, non una persona: non è un dato vero, e resta.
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

// --- Persone inventate per il server finto (stessa forma di PERSONE_INIZIALI) ----------
const COME_OGGI = ['bolle', 'foto', 'segnalazioni'];
const PERSONE_INVENTATE = [
  ...NOMI_INVENTATI.map(nome => ({
    nome, ufficio: '', tipo: 'persona',
    moduli: nome === ADMIN ? ['bolle', 'foto', 'segnalazioni', 'stato-fatture'] : [...COME_OGGI],
    ruoli: ['firma', 'apre', 'riceve', 'todo', ...(nome === ADMIN ? ['coordina', 'amministra'] : [])],
  })),
  { nome: 'Anna', ufficio: 'Contabilità', tipo: 'persona', moduli: ['bolle', 'segnalazioni', 'stato-fatture'], ruoli: ['firma', 'apre', 'riceve', 'todo'] },
  { nome: 'Riunione', ufficio: '', tipo: 'servizio', moduli: [...COME_OGGI], ruoli: ['apre', 'riceve'] },
  { nome: 'Telefono aziendale', ufficio: '', tipo: 'servizio', moduli: ['bolle'], ruoli: ['firma'] },
];
const idPersona = nome => nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const IMPRONTA_FINTA = n => `finta${String(n).padStart(2, '0')}`.padEnd(43, 'x');

// Un BarcodeDetector finto: «vede» il testo messo in window.__qrDaLeggere.
function lettoreFinto() {
  window.__qrDaLeggere = '';
  window.BarcodeDetector = class {
    static async getSupportedFormats() { return ['qr_code']; }
    async detect() { return window.__qrDaLeggere ? [{ rawValue: window.__qrDaLeggere }] : []; }
  };
}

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

async function dispositivo(browser, app, flow, { tema, w, h, mobile, autore = IO, lettore = false }) {
  const t = await aiuto.nuovoTelefono(browser, mobile
    ? { colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h }, userAgent: 'Mozilla/5.0 (Linux; Android 14; Telefono di prova) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' }
    : { colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h }, isMobile: false, hasTouch: false });
  if (lettore) await t.contesto.addInitScript(lettoreFinto);
  await aiuto.configura(t.pagina, app.indirizzo, {
    app: { autore },
    bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
    foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 10, limiteMB: 20 },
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
  const app = await avviaStaticoSostituito(8153);
  const flow = await aiuto.avviaFlow(8154);
  const browser = await aiuto.apriBrowser();
  const imp = f => import(pathToFileURL(path.join(RADICE, 'funzioni', f)).href);
  const idMod = await imp('src/identita.js');
  const { creaAccesso } = await imp('src/accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
  const regole = await imp('src/regole.js');
  const { creaMemoria } = await imp('src/memoria.js');

  // Un server finto nuovo per ogni giro (tema × misura): ogni schermata parte
  // dagli stessi dati.
  let acc = null;
  let identita = null;
  let telefoni = null;
  let senza = null;
  const nuovoServer = () => {
    telefoni = creaTelefoniInMemoria();
    senza = creaTabellaInMemoria();
    identita = idMod.creaIdentita({
      dispositivi: telefoni, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: senza,
      personeIniziali: PERSONE_INVENTATE,
    });
    acc = creaAccesso({ identita, token: TOKEN });
  };
  const archivio = creaMemoria();
  flow.stato.risposte = async (dati, _n, url) => {
    if (url.startsWith('/accesso')) return acc.gestisci(dati);
    if (url.startsWith('/segnalazioni-elenco') && dati && !dati.idSegnalazione && dati.storico === undefined && dati.foto === undefined) return { stato: 200, corpo: { esito: 'ok', modalita: 'elenco', segnalazioni: [] } };
    if (!url.startsWith('/segnalazioni')) return 200;
    return regole.leggi(dati, archivio, { token: TOKEN, identita });
  };

  const elenco = [];
  let errori = 0;
  const testiErrori = new Set();
  const raccogli = t => { errori += t.errori.length; t.errori.forEach(e => testiErrori.add(e.slice(0, 160))); };
  const salva = async (t, nome, tema, w, h, { inCima = true } = {}) => {
    await t.pagina.waitForTimeout(300);
    const trovati = await t.pagina.evaluate(CONTROLLO_VERO, { nomi: [...operatoriVeri, ...viaVera], sigle: VERI_SIGLE });
    if (trovati.length) throw new Error(`«${nome}»: compare dato vero a video: ${trovati.join(', ')}`);
    const file = `${nome}-${tema}-${w}x${h}.png`;
    // Da PC la vista scorre dentro di sé (vista-scorre): si riporta in cima anche lei.
    if (inCima) await t.pagina.evaluate(() => { window.scrollTo(0, 0); for (const e of document.querySelectorAll("#vista, #vista *")) if (e.scrollTop) e.scrollTop = 0; });
    await t.pagina.screenshot({ path: path.join(DESTINAZIONE, file), fullPage: true });
    elenco.push(file);
  };
  const vai = async (t, rotta, selettore = '#vista > *') => {
    await t.pagina.goto(app.indirizzo + '/index.html' + rotta);
    await t.pagina.reload();
    await t.pagina.waitForSelector(selettore, { timeout: 20000 });
    await t.pagina.waitForTimeout(400);
  };
  // Il codice della richiesta diventa quello d'esempio, sul server e sul dispositivo.
  const codiceDEsempio = async (t, codice) => {
    const impronta = await t.pagina.evaluate(async () => (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta);
    const riga = telefoni.righe.get(`in-attesa|${impronta}`);
    riga.Codice = codice;
    await t.pagina.evaluate(c => {
      const s = JSON.parse(localStorage.getItem('llitalia.accesso'));
      s.codice = c;
      s.controllatoIl = new Date().toISOString();
      localStorage.setItem('llitalia.accesso', JSON.stringify(s));
    }, codice);
    return impronta;
  };
  const ricontrolla = t => t.pagina.evaluate(async () => (await import('./core/accesso.js')).ricontrollaAccesso({ forza: true }));

  try {
    for (const tema of ['chiaro', 'scuro']) {
      for (const [w, h, mobile] of [[390, 844, true], [1536, 864, false]]) {
        nuovoServer();
        const dove = mobile ? 'telefono' : 'pc';
        // --- L'amministratore: registrato e assegnato a Carlo Moretti.
        const F = await dispositivo(browser, app, flow, { tema, w, h, mobile, autore: ADMIN, lettore: true });
        await vai(F, '#/registrazione', '#reg-chiedi');
        await F.pagina.fill('#reg-nome', mobile ? 'Telefono di Carlo' : 'PC di Carlo');
        await F.pagina.click('#reg-chiedi');
        await F.pagina.waitForSelector('#reg-qr svg', { timeout: 20000 });
        const impF = await F.pagina.evaluate(async () => (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta);
        identita.scorta.add(impF);
        await F.pagina.evaluate(async p => (await import('./core/accesso.js')).chiamaAccesso('assegna', p), { dispositivo: impF, persona: idPersona(ADMIN) });
        await ricontrolla(F);

        // --- Il dispositivo che si registra.
        const P = await dispositivo(browser, app, flow, { tema, w, h, mobile, autore: IO });
        await vai(P, '#/impostazioni', '#questo-dispositivo');
        await salva(P, `01-${dove}-impostazioni-non-registrato`, tema, w, h);
        if (mobile) {
          // Il link dello Stato fatture di chi non è registrato: l'avviso sopra la richiesta.
          await vai(P, '#/stato-fatture', '#reg-da-stato-fatture');
          await salva(P, `13-${dove}-stato-fatture-link-avviso`, tema, w, h);
        }
        await vai(P, '#/registrazione', '#reg-chiedi');
        if (mobile) await salva(P, `02a-${dove}-registrazione-pulsante-spento`, tema, w, h);
        await P.pagina.fill('#reg-nome', mobile ? 'Telefono di Mario' : 'PC ufficio tecnico');
        await salva(P, `02-${dove}-registrazione-richiesta`, tema, w, h);
        if (mobile) {
          await P.contesto.setOffline(true);
          await P.pagina.click('#reg-chiedi');
          await P.pagina.waitForSelector('#reg-errore', { timeout: 10000 });
          await salva(P, `02b-${dove}-registrazione-non-partita`, tema, w, h);
          await P.contesto.setOffline(false);
        }
        await P.pagina.click('#reg-chiedi');
        await P.pagina.waitForSelector('#reg-qr svg', { timeout: 20000 });
        const impP = await codiceDEsempio(P, CODICE);
        await vai(P, '#/registrazione', '#reg-qr svg');
        await salva(P, `03-${dove}-registrazione-attesa-qr`, tema, w, h);
        if (mobile) {
          await P.pagina.click('#reg-controlla');
          await P.pagina.waitForSelector('#reg-non-ancora:not(.nascosto)', { timeout: 20000 });
          await salva(P, `03b-${dove}-registrazione-non-ancora`, tema, w, h);
          await vai(P, '#/impostazioni', '#questo-dispositivo');
          await salva(P, `01b-${dove}-impostazioni-in-attesa`, tema, w, h);
          await vai(P, '#/registrazione', '#reg-controlla');
        }

        // Una seconda richiesta e un dispositivo da assegnare (abilitato prima
        // della 0.57.0, senza persona), perché il gestionale abbia tutte le sezioni.
        const adesso = new Date().toISOString();
        await telefoni.scrivi('in-attesa', IMPRONTA_FINTA(1), { Nome: 'Telefono di Luca', Tipo: 'telefono', Codice: CODICE_ALTRO, Richiesta: adesso, IdDispositivo: 'dispositivo-finto-01', ChiavePubblica: '' });
        await telefoni.scrivi('abilitati', IMPRONTA_FINTA(2), { Nome: '', NomeDichiarato: 'Giorgio Neri', Tipo: 'telefono', Abilitato: '2026-12-03T09:00:00.000Z', UltimoUso: '2026-12-06T17:40:00.000Z', IdDispositivo: 'dispositivo-finto-02', ChiavePubblica: '', Migrato: true, LeggevaStatoFatture: true });
        // Chi usa l'app senza registrazione (per la tabella dell'interruttore).
        await identita.segnaSenzaRegistrazione('Stefano Gallo', 'dispositivo-finto-03', 'bolle');
        await identita.segnaSenzaRegistrazione('Fabio Costa', 'dispositivo-finto-04', 'segnalazioni');

        await vai(F, '#/impostazioni', '#riquadro-gestione');
        await F.pagina.waitForSelector('#pillole-gestione .badge', { timeout: 10000 }).catch(() => {});
        await salva(F, `05-${dove}-impostazioni-amministratore`, tema, w, h);
        await vai(F, '#/gestione', '#g-richieste');
        await salva(F, `06-${dove}-gestione`, tema, w, h);
        await F.pagina.evaluate(t => { window.__qrDaLeggere = t; }, `LLID1:${impP}:${CODICE}`);
        await F.pagina.click('#g-inquadra');
        await F.pagina.waitForSelector(`[data-richiesta="${impP}"] .codice-letto`, { timeout: 20000 });
        // Il menù «Persona» resta su «Scegli…»: il QR dice quale richiesta è, non chi.
        await salva(F, `07-${dove}-gestione-richiesta-inquadrata`, tema, w, h);
        {
          // Riserve del Designer: la richiesta trovata non sposta le colonne (PC) e «Codice» sta all'altezza di «Persona» (PC e telefono).
          const misura = await F.pagina.evaluate(i => {
            const trovata = document.querySelector(`[data-richiesta="${i}"]`);
            const altra = [...document.querySelectorAll('[data-richiesta]')].find(e => e !== trovata);
            const et = (riga, n) => { const b = riga.querySelectorAll('.campo label')[n].getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top) }; };
            const alto = s => Math.round(trovata.querySelector(s).getBoundingClientRect().height);
            return { codice: et(trovata, 0), persona: et(trovata, 1), codiceSotto: altra ? et(altra, 0) : null, personaSotto: altra ? et(altra, 1) : null, altoCodice: alto('.codice-letto'), altoPersona: alto('select') };
          }, impP);
          console.log(`  misura 07 ${dove}:`, JSON.stringify(misura));
        }
        if (mobile) {
          await F.pagina.click(`[data-abilita="${impP}"]`);
          await F.pagina.waitForFunction(i => /Scegli la persona/.test(document.querySelector(`[data-richiesta="${i}"] .g-esito-riga`).innerText), impP, { timeout: 10000 });
          await salva(F, `07b-${dove}-gestione-scegli-la-persona`, tema, w, h);
          const altra = IMPRONTA_FINTA(1);
          await F.pagina.fill(`[data-codice-di="${altra}"]`, 'ACK999');
          await F.pagina.selectOption(`[data-persona-di="${altra}"]`, idPersona(IO));
          await F.pagina.click(`[data-abilita="${altra}"]`);
          await F.pagina.waitForFunction(i => /Codice sbagliato/.test(document.querySelector(`[data-richiesta="${i}"] .g-esito-riga`).innerText), altra, { timeout: 20000 });
          await salva(F, `07c-${dove}-gestione-codice-sbagliato`, tema, w, h);
        }
        await F.pagina.selectOption(`[data-persona-di="${impP}"]`, idPersona(IO));
        await F.pagina.click(`[data-abilita="${impP}"]`);
        await F.pagina.waitForFunction(i => !document.querySelector(`[data-richiesta="${i}"]`), impP, { timeout: 20000 });

        await P.pagina.click('#reg-controlla');
        await P.pagina.waitForSelector('#reg-fatto', { timeout: 20000 });
        await salva(P, `04-${dove}-registrazione-fatto`, tema, w, h);

        // Una persona aperta: quella appena abilitata. Si rilegge il gestionale,
        // così il dispositivo ha il suo «ultimo uso» (il «Controlla adesso» di P).
        const apriPersona = async () => {
          await vai(F, '#/gestione', '#g-persone');
          if (mobile) {
            await F.pagina.click(`details[data-apri="${idPersona(IO)}"] > summary`);
          } else {
            await F.pagina.click(`button[data-apri="${idPersona(IO)}"]`);
          }
          await F.pagina.waitForSelector(`.g-persona[data-persona="${idPersona(IO)}"]`, { timeout: 10000 });
        };
        await apriPersona();
        await salva(F, `08-${dove}-gestione-persona-aperta`, tema, w, h);
        if (!mobile) {
          // Da PC la vista scorre dentro di sé: per la pagina intera la si lascia crescere.
          const stile = await F.pagina.addStyleTag({ content: '.guscio .vista.vista-larga { height: auto !important; overflow: visible !important; } .barra-moduli { height: auto !important; }' });
          await salva(F, `08p-${dove}-gestione-persona-aperta-pagina-intera`, tema, w, h);
          await stile.evaluate(e => e.remove());
        }
        if (mobile) {
          const persona = `.g-persona[data-persona="${idPersona(IO)}"]`;
          await F.pagina.click(`${persona} [data-riga="moduli-foto"] label`);
          await F.pagina.waitForSelector(`${persona} [data-riga="moduli-foto"] .g-salvato:not(.nascosto)`, { timeout: 10000 });
          await salva(F, `08b-${dove}-gestione-salvato`, tema, w, h);
          const soloAccesso = u => new URL(u).pathname.endsWith('/accesso');
          await F.pagina.route(soloAccesso, r => r.abort());
          await F.pagina.click(`${persona} [data-riga="moduli-bolle"] label`);
          await F.pagina.waitForFunction(s => Boolean((document.querySelector(s) || {}).innerText), `${persona} [data-riga="moduli-bolle"] .g-esito-riga`, { timeout: 10000 });
          await salva(F, `08c-${dove}-gestione-errore-interruttore`, tema, w, h);
          await F.pagina.unroute(soloAccesso);
          await apriPersona();
          await F.pagina.click(`[data-revoca="${impP}"]`);
          await salva(F, `08d-${dove}-gestione-conferma-revoca`, tema, w, h);
          await apriPersona();
          await F.pagina.click(`${persona} [data-disattiva]`);
          await salva(F, `08e-${dove}-gestione-conferma-disattiva`, tema, w, h);
          await apriPersona();
        }
        // L'interruttore: «Acceso» chiede conferma, con chi resta fuori.
        await F.pagina.click('[data-solo="acceso"]');
        await F.pagina.waitForSelector('#g-conferma', { timeout: 10000 });
        await F.pagina.$eval('#g-interruttore', e => e.scrollIntoView({ block: 'center' }));
        await salva(F, `09-${dove}-gestione-interruttore-conferma`, tema, w, h, { inCima: mobile });
        await F.pagina.click('#g-annulla');
        // La stessa conferma senza nessuno senza registrazione: la frase
        // decisa da Francesco il 07/12/2026.
        senza.righe.clear();
        await vai(F, '#/gestione', '#g-richieste');
        await F.pagina.click('[data-solo="acceso"]');
        await F.pagina.waitForSelector('#g-conferma', { timeout: 10000 });
        await F.pagina.$eval('#g-interruttore', e => e.scrollIntoView({ block: 'center' }));
        await salva(F, `10-${dove}-gestione-interruttore-conferma-nessuno`, tema, w, h, { inCima: mobile });
        await F.pagina.click('#g-annulla');

        // Abilitato senza persona (come un dispositivo migrato) che chiede la
        // registrazione: la frase sotto il pulsante, decisione del 07/12/2026.
        const Q = await dispositivo(browser, app, flow, { tema, w, h, mobile, autore: IO });
        await vai(Q, '#/registrazione', '#reg-chiedi');
        await Q.pagina.fill('#reg-nome', mobile ? 'Telefono di Luca' : 'PC magazzino');
        await Q.pagina.click('#reg-chiedi');
        await Q.pagina.waitForSelector('#reg-qr svg', { timeout: 20000 });
        const impQ = await Q.pagina.evaluate(async () => (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta);
        await telefoni.sposta(telefoni.righe.get(`in-attesa|${impQ}`), 'abilitati', { Abilitato: '2026-12-03T09:00:00.000Z', Migrato: true });
        await Q.pagina.evaluate(() => localStorage.removeItem('llitalia.accesso'));
        await vai(Q, '#/registrazione', '#reg-chiedi');
        await Q.pagina.fill('#reg-nome', mobile ? 'Telefono di Luca' : 'PC magazzino');
        await Q.pagina.click('#reg-chiedi');
        await Q.pagina.waitForSelector('#reg-da-assegnare', { timeout: 20000 });
        await salva(Q, `11-${dove}-registrazione-da-assegnare`, tema, w, h);
        raccogli(Q);
        await Q.contesto.close();

        // Registrato senza lo Stato fatture che apre il suo link.
        await vai(P, '#/stato-fatture', '#sf-frase');
        await salva(P, `12-${dove}-stato-fatture-spento`, tema, w, h);
        if (mobile) {
          // Impostazioni di un dispositivo revocato.
          await F.pagina.evaluate(async d => (await import('./core/accesso.js')).chiamaAccesso('revoca', { dispositivo: d }), impP);
          await ricontrolla(P);
          await vai(P, '#/impostazioni', '#questo-dispositivo');
          await salva(P, `14-${dove}-impostazioni-revocato`, tema, w, h);
        }

        raccogli(F);
        raccogli(P);
        await F.contesto.close();
        await P.contesto.close();
      }
    }
  } finally {
    await browser.close();
    await app.chiudi();
    await flow.chiudi();
  }
  for (const e of testiErrori) console.log('  errore:', e);
  console.log(`${elenco.length} schermate in ${DESTINAZIONE}; errori in console: ${errori}`);
  fs.writeFileSync(path.join(DESTINAZIONE, 'elenco.txt'), [...elenco].sort().join('\n') + '\n');
}

main().catch(e => { console.error(e); process.exit(1); });
