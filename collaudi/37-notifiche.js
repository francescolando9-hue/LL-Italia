// Le notifiche a chi tocca (dalla 0.48.0, specifica 0.48.0 §3).
//
//   - «Attiva le notifiche» chiede il permesso SOLO al tocco;
//   - l'iscrizione va alle funzioni col nome e l'id del dispositivo;
//   - all'apertura passata a qualcuno parte una spinta cifrata (aes128gcm) e
//     firmata (VAPID) verso il suo servizio push; non a chi ha fatto il passo;
//   - il service worker la mostra: cantiere · titolo, «Tocca a te»; il tocco
//     apre la scheda;
//   - iscrizione scaduta (410) si toglie; servizio push guasto: il passo
//     arriva lo stesso;
//   - iPhone fuori dalla Home: la frase, niente pulsante.
//
// Niente servizi push veri e niente chiavi su disco: le chiavi VAPID si
// generano qui, in memoria; il telefono ha una sottoscrizione finta (una
// coppia P-256 del collaudo, così la spinta si decifra davvero) e il servizio
// push è un fetch finto. La spinta arriva al service worker vero con CDP
// (`ServiceWorker.deliverPushMessage`), col testo decifrato.
//
// PREVISIONE, scritta prima di girarlo: prima del tocco 0 richieste di
// permesso, dopo 1; 1 iscrizione sul server per Enzo Santovito; apertura di
// Paolo passata a Enzo → 1 spinta all'endpoint di Enzo, con «vapid t=…, k=…»,
// aes128gcm, testo decifrato {titolo «MNG · …», testo «Tocca a te», url della
// scheda}; apertura che Paolo tiene per sé → 0 spinte; notifica mostrata dal
// service worker col titolo e «Tocca a te»; il tocco porta alla scheda;
// servizio push 410 → iscrizione tolta (0 righe), passo ok; servizio push 500
// e servizio che non risponde → passo ok, 2 voci «notifica» nel registro;
// iPhone senza Home: la frase, 0 pulsanti; permesso negato: la frase.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0480';
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/collaudo-0480-enzo';

async function schermata(pagina, nome) {
  const cartella = path.join(__dirname, 'materiale', 'schermate0480');
  fs.mkdirSync(cartella, { recursive: true });
  await pagina.screenshot({ path: path.join(cartella, `${nome}.png`), fullPage: false });
}

const b64url = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const daB64url = t => Buffer.from(String(t).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

// Il telefono che decifra (RFC 8291), come in funzioni/collaudi/webpush.test.js.
function decifra(corpo, ecdh, auth) {
  const sale = corpo.subarray(0, 16);
  const lung = corpo[20];
  const asPubblica = corpo.subarray(21, 21 + lung);
  const cifrato = corpo.subarray(21 + lung);
  const condiviso = ecdh.computeSecret(asPubblica);
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), asPubblica]);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', condiviso, auth, info, 32));
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, sale, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, sale, Buffer.from('Content-Encoding: nonce\0'), 12));
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(cifrato.subarray(cifrato.length - 16));
  const chiaro = Buffer.concat([d.update(cifrato.subarray(0, cifrato.length - 16)), d.final()]);
  return chiaro.subarray(0, chiaro.length - 1).toString('utf8');
}

// Permesso e sottoscrizione finti nella pagina: contano le richieste.
function finti({ endpoint, p256dh, auth, risposta }) {
  const stato = { chieste: 0, permesso: 'default', risposta, sottoscritta: false, chiaveUsata: null };
  window.__notifiche = stato;
  if (window.Notification) {
    Object.defineProperty(Notification, 'permission', { configurable: true, get: () => stato.permesso });
    Notification.requestPermission = async () => {
      stato.chieste += 1;
      stato.permesso = stato.risposta;
      return stato.permesso;
    };
  }
  if (window.PushManager) {
    const iscrizione = () => ({
      endpoint,
      options: { applicationServerKey: stato.chiaveUsata },
      toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh, auth } }),
      unsubscribe: async () => { stato.sottoscritta = false; return true; },
    });
    PushManager.prototype.subscribe = async function (o) {
      stato.sottoscritta = true;
      stato.chiaveUsata = o.applicationServerKey;
      return iscrizione();
    };
    PushManager.prototype.getSubscription = async function () { return stato.sottoscritta ? iscrizione() : null; };
  }
}

module.exports = {
  nome: 'Notifiche: «Attiva le notifiche», spinta cifrata, service worker, guasti',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni', 'src');
    const regole = await import(pathToFileURL(path.join(base, 'regole.js')).href);
    // Dalla 0.63.0 chi non è registrato non apre: i passi mandati qui portano
    // l'identità finta di una persona registrata coi ruoli di prima.
    const DI_PRIMA = (await import(pathToFileURL(path.join(base, '..', 'collaudi', 'identita-di-prima.js')).href)).identitaDiPrima();
    const { creaMemoria } = await import(pathToFileURL(path.join(base, 'memoria.js')).href);
    const { creaNotifiche } = await import(pathToFileURL(path.join(base, 'notifiche.js')).href);
    const webpush = await import(pathToFileURL(path.join(base, 'webpush.js')).href);
    const { creaIscrizioniInMemoria } = await import(pathToFileURL(path.join(base, 'tabelle.js')).href);
    const archivio = creaMemoria();

    // Le chiavi VAPID del collaudo: in memoria, mai su disco.
    const chiavi = { ...webpush.generaChiaviVapid(), soggetto: 'mailto:collaudo@example.invalid' };
    registro.controlla('chiavi VAPID del collaudo valide', webpush.chiaviNonValide(chiavi) === '', webpush.chiaviNonValide(chiavi));
    // La coppia del «telefono»: serve a decifrare la spinta come farebbe il browser.
    const telefono = crypto.createECDH('prime256v1');
    telefono.generateKeys();
    const auth = crypto.randomBytes(16);

    // Il servizio push finto.
    const spinte = [];
    let servizio = 'ok';
    const pushFinto = async (indirizzo, o) => {
      spinte.push({ indirizzo, h: o.headers, corpo: Buffer.from(o.body) });
      if (servizio === 'scaduta') return new Response(null, { status: 410 });
      if (servizio === 'guasto') return new Response(null, { status: 500 });
      if (servizio === 'muto') return new Promise((_, ko) => o.signal.addEventListener('abort', () => ko(new Error('scaduto'))));
      return new Response(null, { status: 201 });
    };
    const registroFunzioni = [];
    const iscrizioni = creaIscrizioniInMemoria();
    const notifiche = creaNotifiche({
      iscrizioni,
      chiavi,
      registra: (dove, e) => registroFunzioni.push(`${dove}: ${e && e.message}`),
      inviaPush: (i, t, c, o) => webpush.inviaPush(i, t, c, { ...o, fetchFn: pushFinto }),
      tetto: 1500,
    });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/segnalazioni-elenco')) return regole.leggi(dati, archivio, { token: TOKEN, notifiche });
      return regole.riceviPasso(dati, archivio, { token: TOKEN, notifiche, identita: DI_PRIMA });
    };

    const { pagina: p, contesto, errori } = await nuovoTelefono(browser);
    await contesto.grantPermissions(['notifications'], { origin: app.indirizzo });
    await contesto.addInitScript(finti, { endpoint: ENDPOINT, p256dh: b64url(telefono.getPublicKey()), auth: b64url(auth), risposta: 'granted' });
    await p.goto(app.indirizzo + '/index.html');
    await aiuto.attendiInstallazione(p);
    await p.evaluate(segn => {
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Enzo Santovito' }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    }, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN });

    registro.titolo('«Attiva le notifiche»: il permesso si chiede solo al tocco');
    await p.goto(app.indirizzo + '/index.html#/segnalazioni');
    await p.waitForSelector('#attiva-notifiche');
    await p.waitForTimeout(800);
    registro.controlla('aperte le segnalazioni, nessuna richiesta di permesso', (await p.evaluate(() => window.__notifiche.chieste)) === 0);
    await p.$eval('#segn-notifiche', e => e.scrollIntoView({ block: 'center' }));
    await schermata(p, '05-attiva-le-notifiche');
    await p.click('#attiva-notifiche');
    await aiuto.attendi(p, () => (document.querySelector('#segn-notifiche') || {}).dataset?.stato === 'attive', 'notifiche attive', 30000);
    registro.controlla('al tocco 1 richiesta di permesso', (await p.evaluate(() => window.__notifiche.chieste)) === 1);
    const righe = [...iscrizioni.righe.values()];
    const dispositivo = await p.evaluate(async () => (await import('./core/dispositivo.js')).idDispositivo());
    registro.controlla('sul server 1 iscrizione, per Enzo Santovito e per l’id di questo telefono, con l’endpoint e le chiavi',
      righe.length === 1 && righe[0].nome === 'Enzo Santovito' && righe[0].dispositivo === dispositivo && righe[0].iscrizione.endpoint === ENDPOINT
        && righe[0].iscrizione.keys.auth === b64url(auth), JSON.stringify(righe.map(r => [r.nome, r.dispositivo])));
    const chiaveUsata = await p.evaluate(() => Array.from(new Uint8Array(window.__notifiche.chiaveUsata)));
    registro.controlla('la sottoscrizione usa la chiave pubblica delle funzioni', b64url(Buffer.from(chiaveUsata)) === chiavi.pubblica);
    registro.controlla('la sezione dice «Notifiche attive per Enzo Santovito»', /Notifiche attive .* per Enzo Santovito/.test(await p.textContent('#notifiche-frase')), await p.textContent('#notifiche-frase'));

    registro.titolo('Paolo apre e passa a Enzo: una spinta, cifrata e firmata');
    let n = 0;
    const apri = async (passaA, titolo) => {
      n += 1;
      const idSegnalazione = `seg-0480-${String(n).padStart(4, '0')}`;
      const r = await regole.riceviPasso({
        token: TOKEN, azione: 'apertura', idClient: `ap-0480-${String(n).padStart(4, '0')}`, idSegnalazione, operatore: 'Paolo Sanzarello', titolo,
        commessa: 'MNG', ambito: 'Alloggio', unita: '7B', piano: 'P7', testo: `${titolo}: vedi sul posto`, passaA,
        dataIntervento: '2026-12-03T10:00:00+01:00', foto: [],
      }, archivio, { token: TOKEN, notifiche, identita: DI_PRIMA, registra: (dove, e) => registroFunzioni.push(`${dove}: ${e && e.message}`) });
      return { r, idSegnalazione };
    };
    const a = await apri('Enzo Santovito', 'Scarico della doccia lento');
    registro.controlla('la segnalazione è registrata', a.r.corpo.esito === 'ok', JSON.stringify(a.r.corpo));
    registro.controlla('1 spinta, all’endpoint di Enzo', spinte.length === 1 && spinte[0].indirizzo === ENDPOINT, String(spinte.length));
    const h = spinte[0] ? spinte[0].h : {};
    registro.controlla('intestazioni: vapid t=…, k=<chiave pubblica>; aes128gcm; TTL',
      new RegExp(`^vapid t=[^,]+, k=${chiavi.pubblica}$`).test(h.Authorization || '') && h['Content-Encoding'] === 'aes128gcm' && Number(h.TTL) > 0, `${(h.Authorization || '').slice(0, 30)}… · ${h['Content-Encoding']}`);
    let messaggio = {};
    try {
      messaggio = JSON.parse(decifra(spinte[0].corpo, telefono, auth));
    } catch (e) {
      messaggio = { errore: e.message };
    }
    registro.dice('testo decifrato', JSON.stringify(messaggio));
    registro.controlla('decifrato: «MNG · titolo», «Tocca a te», l’indirizzo della scheda',
      messaggio.titolo === 'MNG · Scarico della doccia lento' && messaggio.testo === 'Tocca a te' && messaggio.url === `#/segnalazioni/scheda?id=${a.idSegnalazione}`);

    await apri('', 'Paolo la tiene per sé');
    registro.controlla('apertura che Paolo tiene per sé: nessuna spinta (non a chi agisce)', spinte.length === 1, String(spinte.length));

    registro.titolo('Il service worker mostra la notifica; il tocco apre la scheda');
    const cdp = await contesto.newCDPSession(p);
    const registrazioni = [];
    cdp.on('ServiceWorker.workerRegistrationUpdated', e => registrazioni.push(...e.registrations));
    await cdp.send('ServiceWorker.enable');
    await aiuto.attendi(p, () => true, 'pausa', 1000);
    await p.waitForTimeout(500);
    const reg = registrazioni.find(r => r.scopeURL.startsWith(app.indirizzo));
    // Il Chromium senza finestra dei collaudi nega le notifiche a ogni origine
    // (Notification.permission resta «denied» anche col permesso concesso da
    // Playwright o da CDP: provato il 03/12/2026). Il gestore `push` del
    // service worker vero gira lo stesso; quello che chiede al sistema,
    // `showNotification`, il collaudo lo sostituisce nel service worker con
    // uno che annota titolo, testo e dati. La notifica vera del sistema si
    // prova dopo il rilascio, su un telefono (prove dopo il rilascio).
    const [lavoratore] = contesto.serviceWorkers();
    await lavoratore.evaluate(() => {
      self.__mostrate = [];
      self.registration.showNotification = async (titolo, o = {}) => {
        self.__mostrate.push({ titolo, testo: o.body, url: o.data && o.data.url, tag: o.tag, icona: o.icon });
      };
    });
    await cdp.send('ServiceWorker.deliverPushMessage', { origin: app.indirizzo, registrationId: reg.registrationId, data: JSON.stringify(messaggio) });
    let mostrate = [];
    for (let i = 0; i < 50 && mostrate.length === 0; i++) {
      await p.waitForTimeout(200);
      mostrate = await lavoratore.evaluate(() => self.__mostrate || []);
    }
    registro.dice('notifica mostrata', JSON.stringify(mostrate));
    registro.controlla('1 notifica: «MNG · Scarico della doccia lento», «Tocca a te», con l’indirizzo della scheda',
      mostrate.length === 1 && mostrate[0].titolo === messaggio.titolo && mostrate[0].testo === 'Tocca a te' && mostrate[0].url === messaggio.url);
    // La schermata della notifica: il sistema del telefono non si fotografa da
    // qui; il collaudo disegna nella pagina quello che il service worker ha
    // mostrato (titolo e testo letti da getNotifications), dichiarandolo.
    await p.evaluate(m => {
      const d = document.createElement('div');
      d.id = 'facsimile-notifica';
      d.style.cssText = 'position:fixed;top:12px;left:12px;right:12px;z-index:99;background:#fff;border-radius:16px;box-shadow:0 6px 24px rgba(0,0,0,.25);padding:12px 14px;font:15px system-ui;display:flex;gap:10px;align-items:center';
      d.innerHTML = `<img src="./icons/icon-192.png" width="36" height="36" style="border-radius:8px"><div><div style="font-weight:700">${m.titolo}</div><div>${m.testo}</div><div style="color:#888;font-size:12px">Notifica mostrata dal service worker (riprodotta dal collaudo 37)</div></div>`;
      document.body.appendChild(d);
    }, mostrate[0]);
    await schermata(p, '06-notifica-arrivata');
    await p.evaluate(() => document.querySelector('#facsimile-notifica').remove());
    // Il tocco: l'evento notificationclick al gestore vero del service worker,
    // con la notifica annotata sopra (titolo e dati come li ha passati il
    // gestore `push`).
    await lavoratore.evaluate(dati => {
      const evento = new Event('notificationclick');
      evento.notification = { close() {}, data: dati };
      evento.waitUntil = () => {};
      self.dispatchEvent(evento);
    }, { url: mostrate[0] && mostrate[0].url });
    await aiuto.attendi(p, u => location.hash === u, 'scheda aperta dal tocco', 15000, messaggio.url).catch(() => null);
    const dopoTocco = await p.evaluate(() => location.hash);
    registro.controlla('il tocco porta alla scheda della segnalazione', dopoTocco === messaggio.url, dopoTocco);

    registro.titolo('Guasti: iscrizione scaduta, servizio push rotto o muto');
    servizio = 'guasto';
    const g = await apri('Enzo Santovito', 'Servizio push rotto');
    registro.controlla('servizio push 500: il passo è registrato lo stesso, l’iscrizione resta', g.r.corpo.esito === 'ok' && iscrizioni.righe.size === 1);
    servizio = 'muto';
    const inizio = Date.now();
    const m = await apri('Enzo Santovito', 'Servizio push muto');
    const durata = Date.now() - inizio;
    registro.controlla('servizio push che non risponde: il passo è registrato, entro il tetto (1,5 s + 1 s)', m.r.corpo.esito === 'ok' && durata < 4000, `${durata} ms`);
    servizio = 'scaduta';
    const s = await apri('Enzo Santovito', 'Iscrizione scaduta');
    registro.controlla('410: il passo è registrato e l’iscrizione si toglie', s.r.corpo.esito === 'ok' && iscrizioni.righe.size === 0, `${iscrizioni.righe.size} iscrizioni`);
    const voci = registroFunzioni.filter(v => v.startsWith('notifica'));
    registro.dice('registro delle funzioni', voci.join(' | '));
    registro.controlla('i due guasti sono nel registro delle funzioni', voci.length === 2, String(voci.length));
    servizio = 'ok';

    registro.titolo('Permesso negato e iPhone fuori dalla Home');
    await p.evaluate(() => { localStorage.removeItem('llitalia.notifiche'); window.__notifiche.permesso = 'denied'; });
    await p.goto(app.indirizzo + '/index.html#/segnalazioni?x=1');
    await p.waitForSelector('#segn-notifiche');
    registro.controlla('permesso negato: la frase su come riattivarle', /bloccate nelle impostazioni del telefono: riattivale lì [(]Impostazioni del sito, Notifiche[)], poi tocca «Attiva le notifiche»/.test(await p.textContent('#notifiche-frase')), await p.textContent('#notifiche-frase'));
    const iphone = await nuovoTelefono(browser, {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    });
    await iphone.pagina.goto(app.indirizzo + '/index.html');
    await iphone.pagina.evaluate(segn => {
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Enzo Santovito' }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    }, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN });
    await iphone.pagina.goto(app.indirizzo + '/index.html#/segnalazioni');
    await iphone.pagina.waitForSelector('#segn-notifiche');
    const fraseIphone = await iphone.pagina.textContent('#notifiche-frase');
    registro.controlla('iPhone fuori dalla Home: la frase «Aggiungi alla schermata Home», nessun pulsante',
      /Aggiungi alla schermata Home/.test(fraseIphone) && (await iphone.pagina.$('#attiva-notifiche')) === null, fraseIphone);
    await iphone.pagina.$eval('#segn-notifiche', e => e.scrollIntoView({ block: 'center' }));
    await schermata(iphone.pagina, '07-iphone-fuori-dalla-home');
    errori.push(...iphone.errori);
    await iphone.contesto.close();

    const veri = errori.filter(e => !/Failed to load resource|net::/.test(e));
    registro.controlla('nessun errore in console', veri.length === 0, veri.join(' | '));
    await contesto.close();
  },
};
