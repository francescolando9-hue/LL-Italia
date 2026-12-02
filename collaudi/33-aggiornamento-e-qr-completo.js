// Aggiornamento dalla 0.45.0 alla 0.46.0 senza niente da rifare, e QR di
// configurazione completo (specifica 0.46.0 §7 e §7-bis).
//
// Francesco, 02/12/2026: «non voglio che Paolo e Rosario debbano rifare la
// procedura». Il collaudo prende l'albero VERO della 0.45.0 (commit 899108d,
// estratto con `git archive` in `collaudi/materiale/app0450/`), ci configura
// un telefono con i tre moduli, manda una foto e una bolla (storico), mette in
// coda una foto, una bolla e una segnalazione, e fotografa impostazioni, code e
// storico. Poi lo stesso indirizzo serve la 0.46.0: il telefono si aggiorna da
// solo e impostazioni, code e storico devono essere uguali campo per campo.
//
// Durante il confronto l'app crede di essere senza rete (`navigator.onLine`
// falso, la rete vera resta per il service worker): così il motore delle code
// non ritenta e la lista delle segnalazioni non si rilegge. Sono cambiamenti
// che farebbe qualunque apertura, e non c'entrano con l'aggiornamento.
//
// PREVISIONE, scritta prima di girarlo: 0 differenze fra prima e dopo; la
// versione in uso dopo l'aggiornamento è 0.46.0 e «Informazioni» la dice;
// nessuna schermata di benvenuto né richiesta di configurazione. QR completo:
// il link porta i tre moduli; un telefono nuovo li ha tutti e tre uguali a
// quelli del telefono che l'ha generato; un link con la sola Foto non tocca
// Bolle e Segnalazioni già presenti; un link rotto si rifiuta; il link della
// sola Foto di prima continua a funzionare.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { execFileSync } = require('child_process');
const { nuovoTelefono, materiale, attendiInstallazione } = require('./aiuto');

const COMMIT_0450 = '899108d';
const PORTA = 8131;
const TIPI = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.jpg': 'image/jpeg',
};

function alberoDella0450() {
  const radice = path.join(__dirname, '..');
  const cartella = path.join(__dirname, 'materiale', 'app0450');
  if (!fs.existsSync(path.join(cartella, 'sw.js'))) {
    fs.mkdirSync(cartella, { recursive: true });
    const archivio = path.join(__dirname, 'materiale', 'app0450.tar');
    execFileSync('git', ['-C', radice, 'archive', '--format=tar', '-o', archivio, COMMIT_0450]);
    // Percorsi relativi: il tar di Git per Windows legge «C:» come un host remoto.
    execFileSync('tar', ['-xf', 'app0450.tar', '-C', 'app0450'], { cwd: path.dirname(archivio) });
  }
  return cartella;
}

// Un server statico con la radice che si cambia: stesso indirizzo (stessa
// origine, stessi dati del browser), prima la 0.45.0 e poi la 0.46.0.
function serverCommutabile(radiceIniziale) {
  let radice = radiceIniziale;
  const server = http.createServer((req, res) => {
    const rotta = decodeURIComponent(String(req.url).split('?')[0]);
    let file = path.join(radice, rotta === '/' ? 'index.html' : rotta);
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(radice) || !fs.existsSync(file)) { res.writeHead(404); res.end('non trovato'); return; }
    res.writeHead(200, { 'Content-Type': TIPI[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(fs.readFileSync(file));
  });
  return new Promise(r => server.listen(PORTA, '127.0.0.1', () => r({
    indirizzo: `http://127.0.0.1:${PORTA}`,
    cambia: nuova => { radice = nuova; },
    chiudi: () => new Promise(c => server.close(c)),
  })));
}

// Tutto ciò che il telefono tiene: le chiavi `llitalia.*` e ogni archivio
// IndexedDB, con le immagini ridotte a peso e tipo.
const fotografa = pagina => pagina.evaluate(async () => {
  const ls = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const k = localStorage.key(i);
    if (k.startsWith('llitalia.')) ls[k] = localStorage.getItem(k);
  }
  const idb = {};
  const basi = (await indexedDB.databases()).map(d => d.name).sort();
  for (const nome of basi) {
    const db = await new Promise((ok, ko) => { const r = indexedDB.open(nome); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    idb[nome] = {};
    for (const s of [...db.objectStoreNames].sort()) {
      const righe = await new Promise((ok, ko) => {
        const r = db.transaction(s, 'readonly').objectStore(s).getAll();
        r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
      });
      idb[nome][s] = JSON.parse(JSON.stringify(righe, (_k, v) => (v instanceof Blob ? { blob: v.size, tipo: v.type } : v)));
    }
    db.close();
  }
  return { ls, idb };
});

function differenze(a, b, percorso = '', fuori = []) {
  if (JSON.stringify(a) === JSON.stringify(b)) return fuori;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) differenze(a[k], b[k], `${percorso}/${k}`, fuori);
    return fuori;
  }
  fuori.push(`${percorso}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
  return fuori;
}

const b64 = t => Buffer.from(t, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

module.exports = {
  nome: 'Aggiornamento 0.45.0 → 0.46.0 senza niente da rifare, e QR di configurazione completo',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const telefoni = [];
    const errori = [];
    const statico = await serverCommutabile(alberoDella0450());
    const configurazioni = {
      bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA-BOLLE', conservaUltime: 20 },
      foto: { endpoint: flow.endpoint('foto'), token: 'PROVA-FOTO', conservaUltime: 10, limiteMB: 20 },
      segnalazioni: { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: 'LLI-SEGN-collaudo-0460' },
    };
    try {
      registro.titolo('Telefono alla 0.45.0: tre moduli configurati, storico e code piene');
      const t = await nuovoTelefono(browser);
      telefoni.push(t);
      // L'app crede di essere senza rete quando il collaudo lo chiede.
      await t.contesto.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, 'onLine', {
          configurable: true, get: () => localStorage.getItem('collaudo.senzaRete') !== '1',
        });
      });
      const p = t.pagina;
      await p.goto(`${statico.indirizzo}/index.html`);
      await p.evaluate(c => {
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Paolo Sanzarello' }));
        localStorage.setItem('llitalia.bolle', JSON.stringify(c.bolle));
        localStorage.setItem('llitalia.foto', JSON.stringify(c.foto));
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(c.segnalazioni));
      }, configurazioni);
      await p.reload();
      await attendiInstallazione(p);
      const versionePrima = await p.evaluate(async () => (await import('./core/versione.js')).VERSIONE_CODICE);
      registro.controlla('gira la 0.45.0 vera', versionePrima === '0.45.0', versionePrima);

      // Storico: una foto e una bolla arrivate.
      flow.stato.risposte = (_d, _n, url) => (url.startsWith('/segnalazioni') ? { stato: 200, corpo: { esito: 'ok', modalita: 'elenco', segnalazioni: [] } } : 200);
      await p.goto(`${statico.indirizzo}/index.html#/foto`);
      await p.waitForSelector('#commessa');
      await p.selectOption('#commessa', 'MAR');
      await p.setInputFiles('#input-galleria', [materiale('foto-cantiere.jpg')]);
      await aiuto.attendi(p, () => document.querySelectorAll('.foto-anteprima').length === 1, 'anteprima', 60000);
      await aiuto.scegliFase(p);
      await p.click('#invia');
      await aiuto.attendi(p, () => document.querySelectorAll('#lista-coda .badge-inviata').length === 1, 'foto inviata', 60000);
      await p.goto(`${statico.indirizzo}/index.html#/bolle`);
      await p.waitForSelector('#cantiere');
      await p.selectOption('#cantiere', 'MAR');
      await p.setInputFiles('#input-galleria', [materiale('bolla.jpg')]);
      await aiuto.attendi(p, () => document.querySelectorAll('.bolle-anteprima').length === 1, 'anteprima della bolla', 60000);
      await aiuto.attendi(p, () => !document.querySelector('#invia').disabled, 'Invia acceso', 10000);
      await p.click('#invia');
      await aiuto.attendi(p, () => document.querySelectorAll('#lista-coda .badge-inviata').length === 1, 'bolla inviata', 60000);

      // Code piene: da qui l'app crede di essere senza rete.
      await p.evaluate(() => localStorage.setItem('collaudo.senzaRete', '1'));
      await p.goto(`${statico.indirizzo}/index.html#/foto`);
      await p.reload();
      await p.waitForSelector('#commessa');
      await p.selectOption('#commessa', 'MAR');
      await p.setInputFiles('#input-galleria', [materiale('foto-cantiere.jpg')]);
      await aiuto.attendi(p, () => document.querySelectorAll('.foto-anteprima').length === 1, 'anteprima in coda', 60000);
      await aiuto.scegliFase(p);
      await p.click('#invia');
      await aiuto.attendi(p, () => document.querySelectorAll('#lista-coda .badge-coda').length === 1, 'foto in coda', 30000);
      await p.goto(`${statico.indirizzo}/index.html#/bolle`);
      await p.waitForSelector('#cantiere');
      await p.selectOption('#cantiere', 'MAR');
      await p.setInputFiles('#input-galleria', [materiale('bolla2.jpg')]);
      await aiuto.attendi(p, () => document.querySelectorAll('.bolle-anteprima').length === 1, 'anteprima della bolla in coda', 60000);
      await aiuto.attendi(p, () => !document.querySelector('#invia').disabled, 'Invia acceso', 10000);
      await p.click('#invia');
      await aiuto.attendi(p, () => document.querySelectorAll('#lista-coda .badge-coda').length === 1, 'bolla in coda', 30000);
      await p.goto(`${statico.indirizzo}/index.html#/segnalazioni/nuova`);
      await p.waitForSelector('#commessa');
      await p.selectOption('#commessa', 'MNG');
      await p.check('input[name="ambito"][value="Alloggio"]');
      await p.waitForSelector('#unita');
      await p.selectOption('#unita', '7B');
      await p.fill('#testo', 'Segnalazione rimasta in coda alla 0.45.0');
      await p.click('#invia-segnalazione');
      await p.waitForSelector('#segn-coda');
      await p.goto(`${statico.indirizzo}/index.html#/informazioni`);
      await p.waitForTimeout(1000);
      const prima = await fotografa(p);
      const conta = f => Object.fromEntries(Object.entries(f.idb).map(([db, s]) => [db, Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.length]))]));
      registro.dice('alla 0.45.0', JSON.stringify({ chiavi: Object.keys(prima.ls), archivi: conta(prima) }));

      // La versione d'arrivo è quella dell'albero di lavoro (0.46.0 quando il
      // collaudo è nato): scritta a mano, il collaudo fallirebbe a ogni rilascio.
      const attesa = /VERSIONE_CODICE\s*=\s*'([^']+)'/.exec(fs.readFileSync(path.join(__dirname, '..', 'core', 'versione.js'), 'utf8'))[1];
      registro.titolo(`Lo stesso indirizzo serve la ${attesa}: il telefono si aggiorna da solo`);
      statico.cambia(path.join(__dirname, '..'));
      let versione = '';
      const fine = Date.now() + 90000;
      while (versione !== attesa && Date.now() < fine) {
        await p.reload();
        await p.waitForTimeout(1500);
        versione = await p.evaluate(async () => (await import('./core/versione.js')).VERSIONE_CODICE).catch(() => '');
      }
      registro.controlla(`dopo l’aggiornamento gira la ${attesa}`, versione === attesa, versione);
      await p.goto(`${statico.indirizzo}/index.html#/informazioni`);
      await aiuto.attendi(p, (v) => document.body.innerText.includes(v) && !/Lettura in corso/.test(document.body.innerText), 'Informazioni pronta', 20000, attesa);
      const testoInfo = await p.innerText('.info-elenco');
      registro.controlla(`«Informazioni» dice la ${attesa}`, new RegExp(`Versione in uso\\s*${attesa.replace(/\./g, '\\.')}`, 'i').test(testoInfo),
        testoInfo.replace(/\s+/g, ' ').slice(0, 120));
      await p.waitForTimeout(1000);
      const dopo = await fotografa(p);
      const diverse = differenze(prima, dopo);
      registro.dice(`alla ${attesa}`, JSON.stringify({ chiavi: Object.keys(dopo.ls), archivi: conta(dopo) }));
      registro.controlla('impostazioni, code e storico uguali campo per campo', diverse.length === 0, diverse.slice(0, 12).join(' | ') || 'nessuna differenza');
      await p.goto(`${statico.indirizzo}/index.html#/`);
      await p.waitForTimeout(1500);
      registro.controlla('niente benvenuto né configurazione da rifare: si apre la home', /#\/home$/.test(p.url()), p.url());
      errori.push(...t.errori.filter(e => !/0\.45\.0|app0450/.test(e)));

      registro.titolo('QR di configurazione completo');
      await p.evaluate(() => localStorage.removeItem('collaudo.senzaRete'));
      await p.goto(`${statico.indirizzo}/index.html#/impostazioni`);
      await p.waitForSelector('#qr-completo');
      await p.click('#qr-completo');
      await aiuto.attendi(p, () => Boolean(document.querySelector('#qr svg') || document.querySelector('#qr .avviso')), 'codice disegnato', 20000);
      registro.controlla('il codice si disegna, con l’avviso che vale come una password',
        (await p.$$('#qr svg')).length === 1 && /vale come una password/.test(await p.innerText('#condividi-tutto')));
      registro.controlla('e dice quali moduli porta', /Bolle, Foto cantiere, Segnalazioni/.test(await p.innerText('#moduli-nel-qr')), await p.innerText('#moduli-nel-qr'));
      await schermata(p, '08-qr-di-configurazione-completo');
      const link = await p.evaluate(async () => {
        const moduli = [
          (await import('./modules/bolle/index.js')).default,
          (await import('./modules/foto/index.js')).default,
          (await import('./modules/segnalazioni/index.js')).default,
        ];
        return (await import('./core/configurazione-completa.js')).linkCompleto(moduli).link;
      });
      registro.dice('lunghezza del link', link.length);
      registro.controlla('i dati stanno nell’hash, non nella query della pagina', /\/index\.html#\/configura-tutto\?c=/.test(link) || /#\/configura-tutto\?c=/.test(link));

      const nuovo = await nuovoTelefono(browser);
      telefoni.push(nuovo);
      const n = nuovo.pagina;
      await n.goto(`${statico.indirizzo}/index.html`);
      await n.evaluate(() => localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Rosario Incarbone' })));
      await n.goto(link);
      await n.waitForSelector('#applica');
      await n.click('#applica');
      await n.waitForSelector('text=Telefono configurato');
      const dueTelefoni = await Promise.all([p, n].map(pg => pg.evaluate(() => ['llitalia.bolle', 'llitalia.foto', 'llitalia.segnalazioni']
        .map(k => { const v = JSON.parse(localStorage.getItem(k) || '{}'); return [v.endpoint, v.token, v.endpointElenco || ''].join(' ').replace(/api-version=[^& ]*/g, 'api-version'); }))));
      registro.controlla('il telefono nuovo ha i tre moduli con gli stessi indirizzi e codici (api-version corretta come nei link singoli)', JSON.stringify(dueTelefoni[0]) === JSON.stringify(dueTelefoni[1]),
        JSON.stringify(dueTelefoni[1]));
      registro.controlla('e l’indirizzo non tiene più il link', !/configura-tutto\?c=/.test(n.url()), n.url());

      // Un link con la sola Foto: Bolle e Segnalazioni restano come sono.
      const terzo = await nuovoTelefono(browser);
      telefoni.push(terzo);
      const q = terzo.pagina;
      await q.goto(`${statico.indirizzo}/index.html`);
      await q.evaluate(() => {
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Enzo Santovito' }));
        localStorage.setItem('llitalia.bolle', JSON.stringify({ endpoint: 'http://127.0.0.1:9/bolle-di-prima?api-version=2024-10-01', token: 'BOLLE-DI-PRIMA', conservaUltime: 20 }));
      });
      const soloFoto = `${statico.indirizzo}/index.html#/configura-tutto?c=${b64(JSON.stringify({ v: 1, f: { e: flow.endpoint('foto'), t: 'FOTO-NUOVA' } }))}`;
      await q.goto(soloFoto);
      await q.waitForSelector('#applica');
      registro.controlla('dice quali moduli il link lascia come sono', /Bolle/.test(await q.innerText('#configura-tutto')) && /Segnalazioni/.test(await q.innerText('#configura-tutto')));
      await q.click('#applica');
      await q.waitForSelector('text=Telefono configurato');
      const terzoDopo = await q.evaluate(() => ({
        bolle: JSON.parse(localStorage.getItem('llitalia.bolle') || '{}'),
        foto: JSON.parse(localStorage.getItem('llitalia.foto') || '{}'),
        segn: localStorage.getItem('llitalia.segnalazioni'),
      }));
      registro.controlla('un modulo che manca nel link non perde le sue impostazioni',
        terzoDopo.bolle.token === 'BOLLE-DI-PRIMA' && /bolle-di-prima/.test(terzoDopo.bolle.endpoint) && terzoDopo.segn === null,
        JSON.stringify(terzoDopo.bolle));
      registro.controlla('e quello nel link si configura', terzoDopo.foto.token === 'FOTO-NUOVA' && /\/foto\?api-version=2024-10-01/.test(terzoDopo.foto.endpoint), JSON.stringify(terzoDopo.foto));

      await q.goto(`${statico.indirizzo}/index.html#/configura-tutto?c=nonvalido`);
      await q.waitForSelector('h2');
      registro.controlla('un link rotto si rifiuta', /non valida/.test(await q.textContent('h2')));
      await q.goto(`${statico.indirizzo}/index.html#/foto/configura?e=${b64(flow.endpoint('foto'))}&t=${b64('FOTO-SINGOLA')}`);
      await q.waitForSelector('#applica');
      await q.click('#applica');
      registro.controlla('il link del solo modulo Foto, quello già distribuito, funziona ancora',
        (await q.evaluate(() => JSON.parse(localStorage.getItem('llitalia.foto')).token)) === 'FOTO-SINGOLA');
      errori.push(...nuovo.errori, ...terzo.errori);
      registro.controllaConsole(errori, ['Failed to load resource', 'ERR_CONNECTION_REFUSED']);
    } finally {
      for (const tel of telefoni) await tel.contesto.close().catch(() => {});
      await statico.chiudi();
    }
  },
};

async function schermata(pagina, nome) {
  const cartella = path.join(__dirname, 'materiale', 'schermate0460');
  fs.mkdirSync(cartella, { recursive: true });
  await pagina.screenshot({ path: path.join(cartella, `${nome}.png`), fullPage: true });
}
