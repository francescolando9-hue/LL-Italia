// Service worker della shell: precache dell'app, cache-first, fallback offline.
// Da cambiare a ogni rilascio INSIEME a VERSIONE_CODICE in core/versione.js:
// quella dice cosa sta girando, questa cosa è installato, e l'app avvisa
// quando non coincidono.
const VERSIONE = '0.85.0';
const CACHE = `llitalia-${VERSIONE}`;
// Il decodificatore HEIC (circa 2 MB, `core/vendor/libheif/`) sta in una cache a
// parte, col numero della SUA versione e non quello dell'app: non si riscarica a
// ogni rilascio, e non c'entra con il precache «tutto o niente» di qui sopra.
// Il nome NON comincia con `llitalia-`, così chi cerca la cache dell'app non
// trova questa. **Si riempie solo alla prima richiesta** (la prima foto HEIC che
// il browser non disegna da sé): l'installazione non la scarica, perché sono 2 MB
// che la maggior parte degli operatori non userebbe mai, e un download lento non
// deve tenere fermo l'aggiornamento dell'app.
const CACHE_HEIC = 'libreria-heic-1.23.5';
const PERCORSO_HEIC = '/core/vendor/libheif/';
const RISORSE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './core/ui.css',
  './core/guscio.css',
  './core/schermo.js',
  './core/foglio.js',
  './core/unita.js',
  './core/larghezze.js',
  './core/barra-moduli.js',
  './core/riquadri.js',
  './core/riga-errore.js',
  './core/sospesi.js',
  './core/tema.js',
  './core/app.js',
  './core/modulo-non-attivo.js',
  './core/pagina-fornitore.js',
  './core/pagina-commessa.js',
  './core/non-collegato.js',
  './core/sotto-titolo.js',
  './core/tecnico.js',
  './core/parole.js',
  './core/router.js',
  './core/home.js',
  './core/impostazioni.js',
  './core/informazioni.js',
  './core/versione.js',
  './core/cantieri.js',
  './core/operatori.js',
  './core/endpoint.js',
  './core/fotocamera.js',
  './core/dispositivo.js',
  './core/errori.js',
  './core/conferma.js',
  './core/orario.js',
  './core/exif.js',
  './core/byte.js',
  './core/heic.js',
  './core/fasi.js',
  './core/anagrafica.js',
  './core/coda-invio.js',
  './core/configurazione-link.js',
  './core/configurazione-completa.js',
  './core/ambiente.js',
  './core/dati-tecnici.js',
  './core/memoria-persistente.js',
  './core/storico-server.js',
  './core/foto-server.js',
  './core/foto-vista.js',
  './core/foto-vista.css',
  './core/riunione-servizio.js',
  './core/scorrimento.js',
  './core/indirizzi.js',
  './core/vendor/qrcode.mjs',
  './modules/bolle/index.js',
  './modules/bolle/bolle.css',
  './modules/bolle/coda.js',
  './modules/bolle/immagini.js',
  './modules/bolle/impostazioni.js',
  './modules/bolle/invio.js',
  './modules/bolle/vista-impostazioni.js',
  './modules/bolle/configurazione.js',
  './modules/bolle/storico.js',
  './modules/bolle/correzione.js',
  './modules/foto/index.js',
  './modules/foto/foto.css',
  './modules/foto/coda.js',
  './modules/foto/immagini.js',
  './modules/foto/video.js',
  './modules/foto/caricamento.js',
  './modules/foto/impostazioni.js',
  './modules/foto/categorie.js',
  './modules/foto/invio.js',
  './modules/foto/vista-impostazioni.js',
  './modules/foto/configurazione.js',
  './modules/foto/ultime.js',
  './modules/foto/segni.js',
  './modules/riunione/index.js',
  './modules/riunione/riunione.css',
  './modules/segnalazioni/index.js',
  './modules/segnalazioni/segnalazioni.css',
  './modules/segnalazioni/da-pc.js',
  './modules/segnalazioni/da-pc.css',
  './modules/segnalazioni/coda.js',
  './modules/segnalazioni/invio.js',
  './modules/segnalazioni/annulla.js',
  './modules/segnalazioni/impostazioni.js',
  './modules/segnalazioni/configurazione.js',
  './modules/segnalazioni/dettatura.js',
  './modules/segnalazioni/immagini.js',
  './modules/segnalazioni/todo.js',
  './modules/segnalazioni/notifiche.js',
  './core/chiave-telefono.js',
  './core/firma.js',
  './core/accesso.js',
  './core/ponte.js',
  './core/registrazione.js',
  './core/collega.js',
  './core/gestione.js',
  './core/invito.js',
  './core/ripresa.js',
  './core/identita.css',
  './modules/stato-fatture/index.js',
  './modules/stato-fatture/servizio.js',
  './modules/stato-fatture/firma.js',
  './modules/stato-fatture/da-pc.js',
  './modules/stato-fatture/validazione.js',
  './modules/stato-fatture/righe.js',
  './modules/stato-fatture/stato-fatture.css',
  './modules/magazzino/index.js',
  './modules/magazzino/servizio.js',
  './modules/magazzino/stati.js',
  './modules/magazzino/fornitori.js',
  './modules/magazzino/tutti.js',
  './modules/magazzino/materiali.js',
  './modules/magazzino/materiali-vista.js',
  './modules/magazzino/magazzino.css',
  './modules/pagine/dati.js',
  './modules/pagine/riquadri.js',
  './modules/pagine/fornitore.js',
  './modules/pagine/dati-commessa.js',
  './modules/pagine/commessa.js',
  './modules/pagine/pagine.css',
  './modules/sal/index.js',
  './modules/sal/servizio.js',
  './modules/sal/registri.js',
  './modules/sal/invio.js',
  './modules/sal/invio-sospeso.js',
  './modules/sal/centro.js',
  './modules/sal/riepilogo.js',
  './modules/sal/nostro.js',
  './modules/sal/stati.js',
  './modules/sal/importi.js',
  './modules/sal/contributo.js',
  './modules/sal/lavorazioni.js',
  // Dalla 0.65.1 (seconda parte) il percorso unico del SAL.
  './modules/sal/motivobozza.js',
  './modules/sal/passi.js',
  './modules/sal/dafare.js',
  './modules/sal/pagina.js',
  './modules/sal/correzioni.js',
  './modules/sal/sal.css',
  './modules/decisioni/index.js',
  './modules/decisioni/servizio.js',
  './modules/decisioni/decisioni.css',
  // Dalla 0.71.0 il Giro fatture e «Da pagare».
  './modules/giro-fatture/index.js',
  './modules/giro-fatture/da-pagare.js',
  './modules/giro-fatture/servizio.js',
  './modules/giro-fatture/scelte-sospese.js',
  './modules/giro-fatture/giro-fatture.css',
  './modules/giro-fatture/da-pagare.css',
  './core/giri.js',
  './core/fasi-urbanizzazioni.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', evento => {
  evento.waitUntil(
    caches.open(CACHE)
      .then(riempi)
      .then(() => self.skipWaiting())
  );
});

// Il precache non usa `cache.addAll` perché quello passa dalla cache HTTP del
// browser: una versione nuova rischia di riempire la propria cache con i file
// della precedente, e il risultato è un'app che dichiara una versione ed
// esegue quella prima — senza alcun segnale, e stabile fino al rilascio dopo.
// Qui ogni risorsa si chiede con `cache: 'reload'` (salta la cache HTTP) e con
// la versione in coda all'indirizzo (salta anche la cache di GitHub Pages),
// ma si archivia sotto l'indirizzo pulito, che è quello che la pagina chiede.
function riempi(cache) {
  return Promise.all(RISORSE.map(async indirizzo => {
    const separatore = indirizzo.includes('?') ? '&' : '?';
    const risposta = await fetch(`${indirizzo}${separatore}v=${VERSIONE}`, { cache: 'reload' });
    if (!risposta.ok) {
      // Tutto o niente: una cache a metà è peggio di nessuna cache, perché
      // l'app sembra installata e si rompe offline su una risorsa a caso.
      throw new Error(`Precache fallito su ${indirizzo}: ${risposta.status}`);
    }
    await cache.put(indirizzo, risposta);
  }));
}

self.addEventListener('activate', evento => {
  evento.waitUntil(
    caches.keys()
      .then(chiavi => Promise.all(chiavi
        .filter(c => (c.startsWith('llitalia-') && c !== CACHE) || (c.startsWith('libreria-heic-') && c !== CACHE_HEIC))
        .map(c => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

// Le notifiche a chi tocca (dalla 0.48.0, specifica 0.48.0 §3). Il messaggio
// arriva dalle funzioni, cifrato (Web Push, RFC 8291), come JSON:
// { titolo: 'COMMESSA · titolo', testo: 'Tocca a te', url: '#/segnalazioni/scheda?id=…', tag }.
// Un messaggio che non si legge mostra lo stesso una notifica generica: su
// Chrome una spinta senza notifica a video la mostra comunque il browser.
// Dalla 0.71.0 anche «Da pagare» (la notifica della chiusura del giro).
const URL_AMMESSO = /^#\/(segnalazioni\/scheda\?id=[A-Za-z0-9-]{8,64}|da-pagare)$/;

self.addEventListener('push', evento => {
  let m = {};
  try {
    m = evento.data ? evento.data.json() : {};
  } catch {
    m = {};
  }
  const titolo = typeof m.titolo === 'string' && m.titolo.trim() ? m.titolo.slice(0, 120) : 'Segnalazioni';
  const url = typeof m.url === 'string' && URL_AMMESSO.test(m.url) ? m.url : '#/segnalazioni';
  evento.waitUntil(self.registration.showNotification(titolo, {
    body: typeof m.testo === 'string' && m.testo ? m.testo.slice(0, 200) : 'Tocca a te',
    tag: typeof m.tag === 'string' ? m.tag.slice(0, 64) : undefined,
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    data: { url },
  }));
});

// Il tocco apre la scheda: in una finestra dell'app già aperta, se c'è, se no
// in una nuova. L'indirizzo è solo una scheda di segnalazione (controllato sopra).
self.addEventListener('notificationclick', evento => {
  evento.notification.close();
  const url = (evento.notification.data && evento.notification.data.url) || '#/segnalazioni';
  const dove = new URL(`./index.html${url}`, self.registration.scope).href;
  evento.waitUntil((async () => {
    const finestre = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const f of finestre) {
      if (f.url.startsWith(self.registration.scope) && 'focus' in f) {
        // Portarla davanti può non essere concesso: si guida lo stesso.
        try { await f.focus(); } catch { /* resta dov'è */ }
        try {
          return await f.navigate(dove);
        } catch {
          // Una finestra che non si lascia guidare: se ne apre una nuova.
          break;
        }
      }
    }
    return self.clients.openWindow(dove);
  })());
});

self.addEventListener('fetch', evento => {
  const { request } = evento;
  // Lo Stato fatture (dalla 0.50.0, specifica §4) va sempre in rete e non
  // passa mai dalla cache: le sue richieste sono POST verso le funzioni, che
  // qui sotto non si toccano già; la riga lo dice anche per una GET futura.
  if (new URL(request.url).pathname.endsWith('/api/stato-fatture')) return;
  // Il Magazzino (dalla 0.62.0) uguale: sempre in rete, niente copie.
  if (new URL(request.url).pathname.endsWith('/api/magazzino')) return;
  // Il SAL (dalla 0.63.0) uguale: prezzi e importi riservati, niente copie.
  if (new URL(request.url).pathname.endsWith('/api/sal')) return;
  // Le Decisioni (dalla 0.64.0) uguale: sono di chi decide, niente copie.
  if (new URL(request.url).pathname.endsWith('/api/decisioni')) return;
  // Le foto della riunione (29/12/2026) uguale: l'elenco deve essere quello di adesso.
  if (new URL(request.url).pathname.endsWith('/api/riunione')) return;
  // Il Giro fatture (dalla 0.71.0) uguale: fornitori e importi, niente copie.
  if (new URL(request.url).pathname.endsWith('/api/giro-fatture')) return;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;
  if (new URL(request.url).pathname.includes(PERCORSO_HEIC)) {
    evento.respondWith(caches.open(CACHE_HEIC).then(async cache => {
      const inCache = await cache.match(request, { ignoreSearch: true });
      if (inCache) return inCache;
      try {
        const risposta = await fetch(request);
        // Una scrittura in cache che fallisce (memoria del telefono piena) non deve
        // buttare una risposta di rete buona: il decodificatore parte lo stesso,
        // solo non resta in cache.
        if (risposta.ok) {
          try { await cache.put(request.url.split('?')[0], risposta.clone()); } catch { /* cache piena */ }
        }
        return risposta;
      } catch {
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }
    }));
    return;
  }
  // Si guarda SOLO nella cache di questa versione, non in tutte: durante un
  // aggiornamento le cache coesistono per qualche istante, e `caches.match`
  // senza nome le percorre tutte — poteva quindi servire alla pagina un file
  // della versione precedente, mettendo in esecuzione un misto delle due.
  evento.respondWith(
    caches.open(CACHE).then(cache => cache.match(request, { ignoreSearch: true }).then(inCache => {
      if (inCache) return inCache;
      return fetch(request).catch(() => {
        if (request.mode === 'navigate') return cache.match('./index.html');
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      });
    }))
  );
});
