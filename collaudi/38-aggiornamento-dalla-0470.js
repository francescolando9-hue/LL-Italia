// Aggiornamento dalla 0.47.0 alla 0.48.0 senza azioni (specifica 0.48.0 §4).
//
// Il collaudo prende l'albero VERO della 0.47.0 (commit c89060f, estratto con
// `git archive` in `collaudi/materiale/app0470/`), ci configura un telefono
// con i tre moduli, mette in coda una foto e una segnalazione (senza rete),
// salva una storia letta, e fotografa impostazioni e code. Poi lo stesso
// indirizzo serve l'albero di lavoro: il telefono si aggiorna da solo, e
// impostazioni e code devono essere uguali campo per campo. Tornata la rete,
// la segnalazione della 0.47.0 parte com'è (senza to do: chi l'ha aperta non
// l'ha chiesto), nessun permesso di notifica si chiede da solo, e la scheda
// con la storia salvata dalla 0.47.0 (senza `todo`) si apre senza errori.
//
// PREVISIONE, scritta prima di girarlo: 0 differenze; versione 0.48.0 in uso;
// la home si apre senza benvenuto né configurazione; la segnalazione in coda
// arriva (1 apertura), 0 richieste `todo`; 0 richieste di permesso di
// notifica; in Segnalazioni il pulsante «Attiva le notifiche» c'è; la scheda
// si apre; nessun errore in console della 0.48.0.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { execFileSync } = require('child_process');
const { nuovoTelefono, materiale, attendiInstallazione } = require('./aiuto');

const COMMIT_0470 = 'c89060f';
const PORTA = 8132;
const TOKEN = 'LLI-SEGN-collaudo-0480';
const TIPI = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.jpg': 'image/jpeg',
};

function alberoDella0470() {
  const radice = path.join(__dirname, '..');
  const cartella = path.join(__dirname, 'materiale', 'app0470');
  if (!fs.existsSync(path.join(cartella, 'sw.js'))) {
    fs.mkdirSync(cartella, { recursive: true });
    const archivio = path.join(__dirname, 'materiale', 'app0470.tar');
    execFileSync('git', ['-C', radice, 'archive', '--format=tar', '-o', archivio, COMMIT_0470]);
    // Percorsi relativi: il tar di Git per Windows legge «C:» come un host remoto.
    execFileSync('tar', ['-xf', 'app0470.tar', '-C', 'app0470'], { cwd: path.dirname(archivio) });
  }
  return cartella;
}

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

module.exports = {
  nome: 'Aggiornamento 0.47.0 → 0.48.0 senza azioni',

  async esegui({ browser, flow, registro, aiuto }) {
    const statico = await serverCommutabile(alberoDella0470());
    const { pagina: p, contesto, errori } = await nuovoTelefono(browser);
    const ricevute = [];
    flow.stato.risposte = (d, _n, url) => {
      if (url.startsWith('/segnalazioni-elenco')) {
        if (d && d.idSegnalazione) return { stato: 200, corpo: { esito: 'ok', modalita: 'storia', idSegnalazione: d.idSegnalazione, interventi: [] } };
        return { stato: 200, corpo: { esito: 'ok', modalita: 'elenco', segnalazioni: [] } };
      }
      if (url.startsWith('/segnalazioni-ricevitore')) {
        ricevute.push(d);
        return { stato: 200, corpo: { esito: 'ok', id: ricevute.length } };
      }
      return 200;
    };
    try {
      registro.titolo('Telefono alla 0.47.0: tre moduli, code piene, una storia salvata');
      await contesto.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, 'onLine', {
          configurable: true, get: () => localStorage.getItem('collaudo.senzaRete') !== '1',
        });
        // Le richieste di permesso di notifica si contano (non ce ne devono essere).
        window.__permessiChiesti = 0;
        if (window.Notification) {
          const originale = Notification.requestPermission.bind(Notification);
          Notification.requestPermission = (...a) => { window.__permessiChiesti += 1; return originale(...a); };
        }
      });
      await p.goto(`${statico.indirizzo}/index.html`);
      await p.evaluate(c => {
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Paolo Sanzarello' }));
        localStorage.setItem('llitalia.bolle', JSON.stringify({ endpoint: c.bolle, token: 'PROVA-BOLLE', conservaUltime: 20 }));
        localStorage.setItem('llitalia.foto', JSON.stringify({ endpoint: c.foto, token: 'PROVA-FOTO', conservaUltime: 10, limiteMB: 20 }));
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify({ endpoint: c.ric, endpointElenco: c.ele, token: c.token }));
        localStorage.setItem('collaudo.senzaRete', '1');
      }, { bolle: flow.endpoint('bolle'), foto: flow.endpoint('foto'), ric: flow.endpoint('segnalazioni-ricevitore'), ele: flow.endpoint('segnalazioni-elenco'), token: TOKEN });
      await p.reload();
      await attendiInstallazione(p);
      const versionePrima = await p.evaluate(async () => (await import('./core/versione.js')).VERSIONE_CODICE);
      registro.controlla('gira la 0.47.0 vera', versionePrima === '0.47.0', versionePrima);

      await p.goto(`${statico.indirizzo}/index.html#/foto`);
      await p.waitForSelector('#commessa');
      await p.selectOption('#commessa', 'MAR');
      await p.setInputFiles('#input-galleria', [materiale('foto-cantiere.jpg')]);
      await aiuto.attendi(p, () => document.querySelectorAll('.foto-anteprima').length === 1, 'anteprima in coda', 60000);
      await aiuto.scegliFase(p);
      await p.click('#invia');
      await aiuto.attendi(p, () => document.querySelectorAll('#lista-coda .badge-coda').length === 1, 'foto in coda', 30000);
      await p.goto(`${statico.indirizzo}/index.html#/segnalazioni/nuova`);
      await p.waitForSelector('#commessa');
      await p.selectOption('#commessa', 'MNG');
      await p.check('input[name="ambito"][value="Alloggio"]');
      await p.waitForSelector('#unita');
      await p.selectOption('#unita', '7B');
      await p.fill('#titolo', 'Rimasta in coda alla 0.47.0');
      await p.fill('#testo', 'Segnalazione rimasta in coda alla 0.47.0');
      await p.selectOption('#passa-a', 'Enzo Santovito');
      await p.click('#invia-segnalazione');
      await p.waitForSelector('#segn-coda');
      // Una storia salvata dalla 0.47.0 (senza `todo`), com'è dopo una lettura.
      const idSeg = await p.evaluate(() => {
        const storie = { 'seg-0470-salvata': { lettoIl: Date.now(), interventi: [{ azione: 'apertura', operatore: 'Paolo Sanzarello', passaA: '', data: '20261201100000', testo: 'storia della 0.47.0', idClient: 'ap-0470-salvata' }] } };
        localStorage.setItem('llitalia.segnalazioni.storie', JSON.stringify(storie));
        return 'seg-0470-salvata';
      });
      await p.goto(`${statico.indirizzo}/index.html#/informazioni`);
      await p.waitForTimeout(1000);
      const prima = await fotografa(p);
      const conta = f => Object.fromEntries(Object.entries(f.idb).map(([db, s]) => [db, Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.length]))]));
      registro.dice('alla 0.47.0', JSON.stringify({ chiavi: Object.keys(prima.ls), archivi: conta(prima) }));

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
      await p.waitForTimeout(1500);
      const dopo = await fotografa(p);
      const diverse = differenze(prima, dopo);
      registro.controlla('impostazioni e code uguali campo per campo', diverse.length === 0, diverse.slice(0, 12).join(' | ') || 'nessuna differenza');
      await p.goto(`${statico.indirizzo}/index.html#/`);
      await p.waitForTimeout(1500);
      registro.controlla('niente benvenuto né configurazione da rifare: si apre la home', /#\/home$/.test(p.url()), p.url());

      registro.titolo('Tornata la rete: la segnalazione della 0.47.0 parte com’è');
      await p.evaluate(() => localStorage.removeItem('collaudo.senzaRete'));
      await p.goto(`${statico.indirizzo}/index.html#/segnalazioni`);
      await p.reload();
      const fineInvio = Date.now() + 30000;
      while (Date.now() < fineInvio && !ricevute.some(r => r && r.azione === 'apertura')) await p.waitForTimeout(300);
      await p.waitForTimeout(1500);
      registro.controlla('1 apertura arrivata, 0 richieste todo', ricevute.filter(r => r && r.azione === 'apertura').length === 1 && ricevute.filter(r => r && r.azione === 'todo').length === 0,
        JSON.stringify(ricevute.map(r => r && r.azione)));
      await p.waitForSelector('#segn-notifiche');
      registro.controlla('«Attiva le notifiche» c’è, e nessun permesso chiesto da solo',
        (await p.$('#attiva-notifiche')) !== null && (await p.evaluate(() => window.__permessiChiesti)) === 0, String(await p.evaluate(() => window.__permessiChiesti)));

      registro.titolo('La scheda con la storia salvata dalla 0.47.0');
      // La scheda di una segnalazione dell'elenco salvato: se ne mette una
      // nell'elenco del telefono, con l'id della storia salvata.
      await p.evaluate(id => {
        localStorage.setItem('llitalia.segnalazioni.elenco', JSON.stringify({ lettoIl: Date.now(), segnalazioni: [{ id: 7, idSegnalazione: id, commessa: 'MNG', ambito: 'Alloggio', unita: '7B', titolo: 'Storia della 0.47.0', testo: 'x', stato: 'Aperta', toccaA: 'Paolo Sanzarello', apertaDa: 'Paolo Sanzarello', apertaIl: '20261201100000', numeroFoto: 0 }] }));
      }, idSeg);
      await p.goto(`${statico.indirizzo}/index.html#/segnalazioni/scheda?id=${idSeg}`);
      await p.waitForSelector('#segn-titolo-scheda', { timeout: 15000 }).catch(() => null);
      const titolo = await p.$eval('#segn-titolo-scheda', e => e.textContent).catch(() => '');
      registro.controlla('la scheda si apre; la sezione dei to do resta nascosta (nessun to do)',
        titolo !== '' && await p.$eval('#segn-todo-scheda', e => e.classList.contains('nascosto')).catch(() => false), titolo);

      const veri = errori.filter(e => !/Failed to load resource|net::|0\.47\.0|app0470/.test(e));
      registro.controlla('nessun errore in console', veri.length === 0, veri.join(' | '));
    } finally {
      await contesto.close();
      await statico.chiudi();
    }
  },
};
