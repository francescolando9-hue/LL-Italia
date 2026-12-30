// Strumenti comuni dei collaudi.
//
// Qui dentro stanno anche le trappole già pagate: chi scrive un collaudo nuovo
// non deve ritrovarle da solo.
//
// 1. `page.waitForFunction` guarda se il valore restituito è VERO, e una
//    Promise è sempre vera: con un predicato `async` non aspetta niente e
//    misura uno stato a metà. Per le condizioni asincrone si usa `attendi()`,
//    che interroga la pagina da Node con `evaluate`, che invece le Promise le
//    risolve.
// 2. Simulare la rete assente col browser (`context.setOffline`) NON ferma le
//    richieste fatte dal service worker: un collaudo offline fatto così dà per
//    funzionante roba che offline non funziona. Per l'offline vero si SPEGNE
//    il server statico (`statico.chiudi()`).
// 3. Interrogare la cache mentre il service worker la sta riempiendo dà
//    fotografie incoerenti. Si aspetta che il precache sia completo, non che
//    la cache esista.
// 4bis. Il foglio di stile di un modulo si aggiunge a pagina già disegnata
//    (`assicuraStile()`): chi MISURA qualcosa (o legge `innerText`) — altezze, corpi, posizioni —
//    deve aspettare che sia applicato, altrimenti misura la sola shell e
//    legge numeri che a video non esistono mai. Si attende che
//    `document.styleSheets` contenga un foglio di `modules/`.
// 4. I contatori del giorno vivono in localStorage e le code in IndexedDB:
//    fra un sotto-collaudo e l'altro vanno azzerati, altrimenti un'attesa
//    risulta vera prima del tempo. `puliscine()` fa entrambe le cose, e
//    ricarica la pagina perché la cancellazione del database, se una
//    connessione è aperta, resta in sospeso e scatta dopo.
// 4ter. Un elemento che ESISTE non è un elemento PRONTO. I menù della fase e
//    dei livelli nascono vuoti nel markup e li riempie la shell al primo
//    ridisegno, che è asincrono: `waitForSelector('#fase')` passa subito e la
//    lettura delle voci può dare un elenco vuoto. Costa un fallimento ogni
//    cinque o sei giri, cioè il tipo di rosso che si archivia come «flake» e
//    non si guarda più. Si aspetta il marcatore `data-livelli`, che
//    `sincronizzaLivelli` scrive per ULTIMO, quando tutti i menù sono a posto,
//    e lo si legge SOLO con `leggiMarcatore` / `attendiMarcatore` (più sotto):
//    finché non c'è, il menù non è pronto — leggerlo a mano con
//    `.dataset.livelli.startsWith(…)` esplode proprio in quella finestra.
//    E l'attesa deve riguardare il ridisegno che l'AZIONE produce: una
//    condizione che era già vera prima del tocco non aspetta niente. Il
//    pulsante di «Rimanda» dice «Rimanda corretta» già all'apertura, quando la
//    fase dell'invio è stata tolta dall'elenco: aspettare quel testo dopo la
//    scelta leggeva il disegno di prima (collaudo 16, pagata il 26/10/2026).
//    Si aspetta il marcatore con la coppia nuova.
// 6. **«Arrivata al flow» non vuol dire «invio finito».** Il flow riceve la
//    richiesta prima che la pagina abbia registrato la risposta, e in quella
//    finestra il record è ancora su `invio`. Chi RICARICA la pagina lì dentro
//    lascia quel record interrotto e, dalla 0.37.1, al caricamento dopo
//    riparte da solo: al flow arriva una richiesta in più. Non è un difetto
//    — il flow vero risponde `gia_presente` e non nasce nessun doppione — ma
//    ogni controllo fatto sull'INDICE di `flow.stato.ricevuti` si sposta di
//    uno, e il collaudo legge un payload che non è quello in prova. Due
//    regole: prima di ricaricare si aspetta lo stato **«Inviata»**, non
//    l'arrivo al flow; e i payload si cercano per CONTENUTO
//    (`ricevuti.find(r => 'tipo' in r)`), non per posizione. Trappola pagata
//    il 30/09/2026: 2 controlli su 373, solo nella suite completa, dove tutto
//    è più lento — esattamente il rosso che si archivierebbe come «flake».
// 7. **Una riga VIDEO in coda fa sbordare la pagina in orizzontale** (layout
//    viewport 482 px invece di 390, misurato il 13/10/2026 anche sul commit
//    0.38.1: preesiste alla 0.39.0), e la barra fissa «Invia» finisce fuori
//    dallo schermo: un `page.click('#invia')` fallisce con «intercepts pointer
//    events», anche se il pulsante è acceso. Con foto non succede, e per questo
//    nei collaudi che le inviano si è visto solo quando un caso ha mandato un
//    video. Chi manda un video in un collaudo parte, nei casi dopo, da una coda
//    vuota (23-palazzina-parti-comuni.js azzera il database delle foto).
// 8. **La guardia sui duplicati del flow finto restava accesa** da un collaudo
//    all'altro, fino alla 0.41.0: `esegui.js` non la spegneva, e dal 17 al 24
//    si partiva con `deduplica` accesa dal 16. Dalla 0.41.1 `esegui.js`
//    rimette `deduplica`, `nonRispondere` e `giaPresenti` come all'accensione
//    prima di ogni collaudo: un collaudo lanciato da solo e nella suite trova
//    lo stesso flow. Chi ha bisogno della guardia la accende da sé, come prima.
// 5. `node --check` su un file dell'app NON prova che il browser lo accetti:
//    lo controlla come script CommonJS e lascia passare errori che in un
//    modulo ES sono fatali. Il controllo giusto è
//    `node --input-type=module --check < file`. Trappola pagata il 18/09/2026
//    con un backtick dentro un commento HTML dentro un template literal: il
//    backtick chiude il template, il file diventa sintatticamente assurdo,
//    `node --check` dice ok, e il collaudo riporta soltanto «#fase non
//    visibile» — un sintomo che non somiglia in niente alla causa.
// 9. **Un controllo d'ASSENZA su un selettore che il codice non produce più
//    non può fallire.** Nella 0.57.0 tre controlli «nessun
//    `#sf-voce-richiesta`» restavano verdi anche con la voce vecchia di nuovo
//    a video, perché quell'id non esisteva più (revisore, 07/12/2026). Per
//    dire «questa cosa non c'è» si cerca ciò che l'utente LEGGE (il testo) e
//    si vuole presente ciò che c'è al suo posto; e lo si vede fallire
//    rimettendo la cosa vecchia.
// 10. **Una schermata mostra lo stato che lo script ha preparato.** Il
//    Designer ha bloccato la 0.57.0 per un menù «già scelto»: lo sceglieva lo
//    script prima dello scatto, non l'app. Davanti a un rilievo su una
//    schermata si legge prima lo script che l'ha fatta, poi l'app.
// 11. **Una pagina lasciata aperta da un collaudo parla nei collaudi dopo.**
//    Il 53 ne lasciava aperte cinque fino alla fine della suite: ogni 2 e 5
//    minuti chiedevano accessi e conteggi al flow finto. Il 29/12/2026 due di
//    quelle richieste sono cadute mentre il 113 contava le bolle: «4 file
//    invece di 2», due senza commessa, verde rilanciato da solo. Ogni collaudo
//    chiude i suoi dispositivi; `esegui.js` chiude quelli rimasti e lo dice.
//    Anche il 105 ne faceva le spese (22/12/2026): «non è partito niente» si conta
//    sulle richieste della propria pagina, non su tutto ciò che arriva al flow finto.
// 12. **`$eval` legge in due passi.** Prende l'elemento, poi lo legge: se in mezzo
//    la pagina lo ridisegna, legge quello già tolto, senza spazi in `innerText` e
//    senza stili. Su ciò che si ridisegna da sé («Oggi», la fascia del visore) si
//    cerca e si legge in un passo solo, con `evaluate` e `querySelector`. Costava al
//    153 un rosso ogni sei giri, su controlli diversi (30/12/2026).

const http = require('http');
const fs = require('fs');
const path = require('path');

const RADICE = path.join(__dirname, '..');
const MATERIALE = path.join(__dirname, 'materiale');
// La porta si sceglie con COLLAUDI_PORTA quando due copie di lavoro fanno
// girare i collaudi insieme (0.62.0, tre sessioni in parallelo): il flow finto
// sta sempre sulla porta dopo. Senza la variabile restano 8123 e 8124.
const PORTA_APP = Number(process.env.COLLAUDI_PORTA) || 8123;
const PORTA_FLOW = PORTA_APP + 1;

// Anche il banco dell'usabilità serve i file con questa tabella: una sola (0.66.6;
// il banco serviva i .mjs come octet-stream e QR e HEIC non si caricavano).
const TIPI = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.md': 'text/markdown; charset=utf-8', '.mp4': 'video/mp4', '.webm': 'video/webm',
};

// --- Server dell'app -------------------------------------------------------
// Serve il repo così com'è. Va spento a comando: è l'unico modo onesto di
// provare l'offline (trappola 2).
function avviaStatico(porta = PORTA_APP) {
  const server = http.createServer((req, res) => {
    const rotta = decodeURIComponent(String(req.url).split('?')[0]);
    let file = path.join(RADICE, rotta === '/' ? 'index.html' : rotta);
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(RADICE) || !fs.existsSync(file)) { res.writeHead(404); res.end('non trovato'); return; }
    res.writeHead(200, { 'Content-Type': TIPI[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  return new Promise(risolvi => server.listen(porta, '127.0.0.1', () => risolvi({
    indirizzo: `http://127.0.0.1:${porta}`,
    chiudi: () => new Promise(r => server.close(r)),
  })));
}

// --- Flow finto ------------------------------------------------------------
// Riceve gli invii come farebbe Power Automate, e sa anche rifiutare: gli
// errori vanno provati, non immaginati.
function avviaFlow(porta = PORTA_FLOW) {
  // `deduplica` fa comportare il flow finto come quello vero: la guardia sui
  // duplicati riconosce un `idClient` già visto, risponde `200 gia_presente` e
  // NON crea un secondo file. Serve a «Rimanda la stessa», che esiste proprio
  // per farsi dire questo. Spenta per default: gli altri collaudi contano
  // `ricevuti` come «richieste arrivate» e non devono cambiare comportamento.
  // `nonRispondere` simula la richiesta che resta appesa: il flow riceve e non
  // risponde mai. È il caso che il 29/09/2026 ha lasciato un elemento su
  // «Invio in corso» per sette giorni, e senza un server che sappia tacere
  // non si può provare.
  const stato = { ricevuti: [], stato: 200, corpo: '', risposte: null, deduplica: false, giaPresenti: 0, nonRispondere: false, decisioni: null, riunione: null };
  const appese = [];
  const gestore = (req, res) => {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, PUT, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Content-Range',
    };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
    let corpo = '';
    req.on('data', p => { corpo += p; });
    req.on('end', () => {
      let dati = null;
      try { dati = JSON.parse(corpo); } catch { dati = { nonJson: corpo.length }; }
      // Le Decisioni (dalla 0.64.0) chiedono da sole il loro numero a ogni
      // apertura dell'app, per chiunque sia registrato: quelle richieste non
      // entrano in `ricevuti` e non consumano le risposte degli altri collaudi
      // (il 29 conta i passaggi e il primo lo fa fallire). Le serve
      // `stato.decisioni` (come `risposte`) quando c'è, il collaudo 63;
      // altrimenti «nessuna decisione».
      if (String(req.url).startsWith('/decisioni')) {
        const rispondi = valore => {
          if (res.destroyed) return;
          res.writeHead(valore.stato, { ...cors, 'Content-Type': 'application/json' });
          res.end(JSON.stringify(valore.corpo || {}));
        };
        const scelta = typeof stato.decisioni === 'function'
          ? stato.decisioni(dati, String(req.url))
          : { stato: 200, corpo: { esito: 'ok', daPrendere: 0, vede: false, lista: true } };
        Promise.resolve(scelta).then(rispondi, () => rispondi({ stato: 500, corpo: {} }));
        return;
      }
      // Le foto della riunione (29/12/2026) uguale: le chiede ogni dispositivo registrato, da sé.
      // Le serve `stato.riunione` quando c'è (collaudi 153-155, banco-riunione.js); altrimenti
      // il servizio è spento, com'è quando l'app esce.
      if (String(req.url).startsWith('/riunione')) {
        const scelta = typeof stato.riunione === 'function' ? stato.riunione(dati) : { stato: 200, corpo: { esito: 'spento' } };
        Promise.resolve(scelta).then(async valore => {
          if (valore.ritardo) await new Promise(r => setTimeout(r, valore.ritardo));
          if (res.destroyed) return;
          res.writeHead(valore.stato, { ...cors, 'Content-Type': valore.binario ? valore.tipo : 'application/json' });
          res.end(valore.binario || JSON.stringify(valore.corpo || {}));
        }, () => { res.writeHead(500, cors); res.end('{}'); });
        return;
      }
      if (stato.nonRispondere) {
        stato.ricevuti.push(dati);
        appese.push(res);
        return;
      }
      const chiave = dati && dati.idClient;
      const giaVisto = stato.deduplica && chiave
        && stato.ricevuti.some(r => r && r.idClient === chiave);
      stato.ricevuti.push(dati);
      if (giaVisto) {
        stato.giaPresenti += 1;
        res.writeHead(200, { ...cors, 'Content-Type': 'application/json' });
        res.end('{"esito":"gia_presente"}');
        return;
      }
      // `risposte` permette a un collaudo di decidere invio per invio. Può
      // restituire lo stato HTTP (un numero, come sempre) oppure, dalla 0.43.0,
      // `{ stato, corpo }`: serve al modulo Segnalazioni, che LEGGE dal flow e
      // ha bisogno di un corpo diverso a ogni richiesta. Riceve anche
      // l'indirizzo chiesto, per distinguere ricevitore ed elenco.
      // Può anche restituire una Promise: il collaudo 29 risponde con le regole
      // vere delle funzioni (funzioni/src/regole.js), che sono asincrone.
      const scelta = typeof stato.risposte === 'function'
        ? stato.risposte(dati, stato.ricevuti.length, String(req.url)) : stato.stato;
      // Dalla 0.47.0 una risposta può essere anche binaria (`{ stato, binario,
      // tipo }`, la foto intera delle funzioni) e può arrivare in ritardo
      // (`ritardo` in ms: il «server lento»).
      Promise.resolve(scelta).then(async valore => {
        if (valore && valore.ritardo) await new Promise(r => setTimeout(r, valore.ritardo));
        if (res.destroyed) return;
        if (valore && valore.binario) {
          // `intestazioni` (dalla 0.65.1): quelle della funzione vera, per il PDF del SAL.
          res.writeHead(valore.stato, { ...cors, 'Content-Type': valore.tipo || 'application/octet-stream', ...(valore.intestazioni || {}) });
          res.end(valore.binario);
          return;
        }
        const conCorpo = valore && typeof valore === 'object';
        res.writeHead(conCorpo ? valore.stato : valore, { ...cors, 'Content-Type': 'application/json' });
        res.end(conCorpo
          ? (typeof valore.corpo === 'string' ? valore.corpo : JSON.stringify(valore.corpo || {}))
          : (stato.corpo || '{}'));
      }, () => { res.writeHead(500, cors); res.end('{}'); });
    });
  };
  let server = http.createServer(gestore);
  const accendi = () => new Promise(r => server.listen(porta, '127.0.0.1', r));
  return accendi().then(() => ({
    stato,
    indirizzo: `http://127.0.0.1:${porta}`,
    endpoint: nome => `http://127.0.0.1:${porta}/${nome}?api-version=1`,
    azzera: () => { stato.ricevuti.length = 0; },
    // Senza campo non è irraggiungibile solo l'app: è irraggiungibile anche il
    // magazzino. Spegnere solo il server dell'app farebbe partire gli invii e
    // il collaudo offline direbbe una cosa per un'altra.
    // Le risposte lasciate appese vanno chiuse, o il server non si spegne.
    sospendi: () => {
      for (const res of appese.splice(0)) { try { res.destroy(); } catch { /* già chiusa */ } }
      return new Promise(r => server.close(r));
    },
    riprendi: () => { server = http.createServer(gestore); return accendi(); },
    chiudi: () => {
      for (const res of appese.splice(0)) { try { res.destroy(); } catch { /* già chiusa */ } }
      return new Promise(r => server.close(r));
    },
  }));
}

// --- Browser ---------------------------------------------------------------
// La fotocamera finta serve al collaudo della fotocamera interna: senza, ogni
// `getUserMedia` fallisce e quel pezzo di app resterebbe non provato. Non
// cambia niente per gli altri collaudi, che la fotocamera non la aprono.
const ARGOMENTI = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];

async function apriBrowser() {
  const { chromium } = require('playwright');
  try {
    return await chromium.launch({ args: ARGOMENTI });
  } catch {
    return chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ARGOMENTI });
  }
}

// Telefono: viewport stretto, touch, e raccolta di TUTTI gli errori — un
// collaudo che passa lasciando errori in console non è passato.
// `opzioni` si passa a Playwright così com'è: serve per esempio a fissare il
// fuso del telefono (`timezoneId`), senza il quale un collaudo sulle ore
// darebbe risultati diversi a seconda di dove gira.
//
// **CPU rallentata** (dal 26/10/2026): `node collaudi/esegui.js --cpu=4` fa
// girare ogni telefono con la CPU del browser rallentata quattro volte (CDP,
// `Emulation.setCPUThrottlingRate`). Serve a riprodurre i rossi che compaiono
// solo quando tutto è più lento — la suite completa, un PC carico — invece di
// aspettare che capitino: un collaudo che legge il risultato prima che sia
// assestato diventa rosso qui in modo ripetibile. Senza l'argomento non cambia
// niente.
//
// **Letture della coda ritardate**: `--ritardo-letture=300` fa arrivare
// all'app con 300 ms di ritardo il risultato di ogni lettura da IndexedDB
// (transazioni `readonly`: è così che `elenca()` delle due code legge). La CPU
// rallentata non basta per questo tipo di rosso: la lettura la fa il processo
// del browser, non la pagina, e il ritardo che conta — fra un tocco e il
// ridisegno che lo riflette, che passa da `elenca()` — resta di pochi
// millisecondi anche a ×20. È la leva con cui si è provata la causa del rosso
// del collaudo 16 il 26/10/2026. Il codice dell'app non si tocca: cambia solo
// QUANDO le arriva la risposta, come su un telefono lento.
const argomento = (nome, predefinito) =>
  Number((process.argv.find(a => a.startsWith(`--${nome}=`)) || '').split('=')[1]) || predefinito;
const RALLENTAMENTO_CPU = argomento('cpu', 1);
const RITARDO_LETTURE_MS = argomento('ritardo-letture', 0);

async function nuovoTelefono(browser, opzioni = {}) {
  const contesto = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, ...opzioni,
  });
  if (RITARDO_LETTURE_MS > 0) {
    await contesto.addInitScript(ms => {
      const originale = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, 'oncomplete');
      Object.defineProperty(IDBTransaction.prototype, 'oncomplete', {
        configurable: true,
        get() { return originale.get.call(this); },
        set(funzione) {
          const ritarda = funzione && this.mode === 'readonly';
          originale.set.call(this, ritarda ? evento => setTimeout(() => funzione.call(this, evento), ms) : funzione);
        },
      });
    }, RITARDO_LETTURE_MS);
  }
  const pagina = await contesto.newPage();
  if (RALLENTAMENTO_CPU > 1) {
    const cdp = await contesto.newCDPSession(pagina);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RALLENTAMENTO_CPU });
  }
  const errori = [];
  pagina.on('console', m => { if (m.type() === 'error') errori.push(m.text()); });
  pagina.on('pageerror', e => errori.push('pageerror: ' + e.message));
  pagina.on('dialog', d => d.accept());
  return { contesto, pagina, errori };
}

// --- Attese ----------------------------------------------------------------
// L'attesa vera per le condizioni asincrone (trappola 1).
async function attendi(pagina, funzione, descrizione, limite = 60000, argomento) {
  const fine = Date.now() + limite;
  let ultimo;
  while (Date.now() < fine) {
    ultimo = await pagina.evaluate(funzione, argomento);
    if (ultimo) return ultimo;
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error(`Attesa scaduta (${descrizione})`);
}

// Service worker attivo E precache completo (trappola 3).
async function attendiInstallazione(pagina) {
  const attese = await pagina.evaluate(async () => {
    const testo = await (await fetch('./sw.js')).text();
    return testo.match(/const RISORSE = \[([\s\S]*?)\];/)[1]
      .split('\n').map(r => (r.match(/'([^']+)'/) || [])[1]).filter(Boolean).length;
  });
  await attendi(pagina, async quante => {
    const nome = (await caches.keys()).find(n => n.startsWith('llitalia-'));
    if (!nome) return false;
    const registrazione = await navigator.serviceWorker.getRegistration();
    if (!registrazione || !registrazione.active || !navigator.serviceWorker.controller) return false;
    return (await (await caches.open(nome)).keys()).length === quante;
  }, 'service worker attivo con precache completo', 90000, attese);
  return attese;
}

// --- Configurazione del telefono ------------------------------------------
async function configura(pagina, indirizzoApp, impostazioni = {}) {
  await pagina.goto(indirizzoApp + '/index.html');
  await pagina.evaluate(dati => {
    localStorage.setItem('llitalia.app', JSON.stringify(dati.app));
    if (dati.bolle) localStorage.setItem('llitalia.bolle', JSON.stringify(dati.bolle));
    if (dati.foto) localStorage.setItem('llitalia.foto', JSON.stringify(dati.foto));
  }, {
    app: { autore: 'Paolo Sanzarello', ...(impostazioni.app || {}) },
    // Fino alla 0.37.8 qui si preimpostava `ultimaFase: 'Bonifica'`, «come un
    // telefono che la fase l'ha già scelta una volta», e i collaudi partivano
    // con la fase già nel menù. Dalla 0.37.9 la fase non si ricorda più —
    // è il difetto delle 38 bolle del 05/10/2026 — quindi quel valore non lo
    // legge più nessuno, e un collaudo che manda una foto la fase la SCEGLIE,
    // come l'operatore. Vedi `scegliFase` qui sotto.
    bolle: impostazioni.bolle || undefined,
    foto: impostazioni.foto || undefined,
  });
}

// Scegliere la fase come la sceglie l'operatore, aspettando che il menù sia
// pronto per quella commessa (trappola 4ter). Serve a ogni collaudo che manda
// una foto: dalla 0.37.9 la fase si parte da «— scegli la fase —» e senza non
// si invia. `Bonifica` non pretende livelli: è il percorso più corto, e i
// livelli hanno il loro collaudo (15-livelli.js).
async function scegliFase(pagina, fase = 'Bonifica', limite = 10000) {
  await attendiMarcatore(pagina, () => true, 'menù della fase pronto', { limite });
  await pagina.selectOption('#fase', fase);
}

// --- Il marcatore dei menù (trappola 4ter) ----------------------------------
// `data-livelli` sul menù della fase dice per quale coppia `commessa|fase` la
// shell ha costruito i menù; lo scrive per ULTIMO, quando sono a posto. Si
// legge SOLO da qui, in tutti i collaudi: fino al 26/10/2026 c'erano 21 letture
// scritte a mano come `….dataset.livelli.startsWith(…)`, e con il marcatore non
// ancora scritto davano un TypeError che fermava tutto il collaudo (visto sul 16
// a CPU ×10 e con le letture ritardate). **Assente vuol dire «non ancora
// pronto»**, non un errore: si aspetta ancora. `prefisso` è quello dei menù del
// riquadro «Rimanda» (`r-`).
function leggiMarcatore(pagina, prefisso = '') {
  return pagina.evaluate(p => {
    const menu = document.querySelector(`#${p}fase`);
    if (!menu || menu.dataset.livelli === undefined || menu.querySelectorAll('option').length < 2) return null;
    return menu.dataset.livelli;
  }, prefisso);
}

// Aspetta che il marcatore ci sia e soddisfi `condizione`, che si scrive in
// Node e riceve la stringa: `m => m.startsWith('MNG|')`, `m => m === 'MNG|Cantiere'`,
// `() => true` per «pronto, comunque sia».
async function attendiMarcatore(pagina, condizione, descrizione, { prefisso = '', limite = 10000 } = {}) {
  const fine = Date.now() + limite;
  let ultimo = null;
  while (Date.now() < fine) {
    ultimo = await leggiMarcatore(pagina, prefisso);
    if (ultimo !== null && condizione(ultimo)) return ultimo;
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error(`Attesa scaduta (${descrizione}; marcatore ${ultimo === null ? 'assente' : `«${ultimo}»`})`);
}

// Riparte pulito: contatori del giorno e code svuotati (trappola 4).
async function puliscine(pagina, database = ['llitalia-bolle', 'llitalia-foto']) {
  await pagina.evaluate(nomi => {
    localStorage.clear();
    for (const nome of nomi) {
      const q = indexedDB.deleteDatabase(nome);
      q.onblocked = () => {};
    }
  }, database);
  await pagina.reload();
}

// --- Registro degli esiti --------------------------------------------------
// Il collaudo dice i numeri e poi dice se tornano: «verde» da solo non vale.
function creaRegistro(nome) {
  const righe = [];
  let falliti = 0;
  return {
    nome,
    titolo(testo) { righe.push(''); righe.push(`— ${testo}`); console.log(`\n— ${testo}`); },
    dice(etichetta, valore) {
      const riga = `   ${etichetta}: ${typeof valore === 'string' ? valore : JSON.stringify(valore)}`;
      righe.push(riga); console.log(riga);
    },
    controlla(descrizione, condizione, dettaglio = '') {
      if (!condizione) falliti += 1;
      const riga = `   ${condizione ? '✓' : '✗ FALLITO'} ${descrizione}${dettaglio ? ` — ${dettaglio}` : ''}`;
      righe.push(riga); console.log(riga);
      return Boolean(condizione);
    },
    // Un collaudo che passa lasciando errori in console non è passato.
    controllaConsole(errori, ammessi = []) {
      const veri = errori.filter(e => !ammessi.some(a => e.includes(a)));
      return this.controlla('nessun errore in console', veri.length === 0, veri.join(' | '));
    },
    get falliti() { return falliti; },
  };
}

function materiale(nome) {
  const file = path.join(MATERIALE, nome);
  if (!fs.existsSync(file)) {
    throw new Error(`Manca il materiale di prova "${nome}": esegui prima "node collaudi/materiale.js"`);
  }
  return file;
}

// «Per l'ufficio ▸» (Designer, 21/12/2026): il segno accanto alle parole, la zona da toccare su tutta la riga.
// Il ▸ è un ::after e non si misura da solo: si misura dove finiscono le parole (un Range sul testo) e come
// è disposta la riga. `accanto` è vero se le parole finiscono entro 200 px dall'inizio della riga e la riga
// non spinge il segno in fondo (justify-content diverso da space-between / flex-end).
async function frecciaUfficio(pagina, sel) {
  return pagina.evaluate(s => {
    const x = document.querySelector(s); if (!x) return null;
    const r = x.getBoundingClientRect();
    const rg = document.createRange(); rg.selectNodeContents(x);
    const t = rg.getBoundingClientRect();
    const cs = getComputedStyle(x);
    const dopo = getComputedStyle(x, '::after').content;
    const fineParole = Math.round(t.right - r.left);
    return { larga: Math.round(r.width), alta: Math.round(r.height), fineParole, disposizione: cs.justifyContent, segno: dopo,
      accanto: /▸/.test(dopo) && fineParole <= 200 && !/space-between|flex-end|end|right/.test(cs.justifyContent) };
  }, sel).catch(() => null);
}

// Giro fatture n. 75 (Designer, 21/12/2026 17:23): sotto i 1.700 px, aperta una fattura, l'elenco è una striscia.
// Prima di toccare una riga o un pulsante dell'elenco lo si riapre toccando la striscia, come farebbe chi usa l'app.
async function riapriElenco(pagina) {
  // La striscia si cerca e si guarda nello stesso istante, dentro la pagina: con un elemento preso prima, un ridisegno
  // fra le due letture lo stacca, risulta «non visibile» e l'elenco resta chiuso (collaudo 128, 29/12/2026: 2 corse su 3).
  const chiuso = () => pagina.evaluate(() => { const s = document.querySelector('#gf-striscia'); return Boolean(s && s.getClientRects().length); });
  for (let i = 0; i < 10 && await chiuso(); i += 1) {
    await pagina.click('#gf-striscia', { timeout: 1000 }).catch(() => {});
    await pagina.waitForSelector('.gf-riga', { state: 'visible', timeout: 500 }).catch(() => {});
  }
}

module.exports = {
  RADICE, MATERIALE, PORTA_APP, PORTA_FLOW,
  avviaStatico, avviaFlow, apriBrowser, nuovoTelefono,
  attendi, attendiInstallazione, configura, scegliFase, leggiMarcatore, attendiMarcatore,
  puliscine, creaRegistro, materiale, TIPI, frecciaUfficio, riapriElenco,
};
