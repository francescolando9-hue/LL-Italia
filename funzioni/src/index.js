// Le due funzioni del modulo Segnalazioni su Azure Functions (modello v4 per
// Node.js). Qui c'è solo il collegamento: leggere la richiesta, chiamare le
// regole (src/regole.js) con l'archivio SharePoint, rispondere. Le regole non
// stanno qui perché devono girare uguali nei collaudi.
//
//   POST /api/segnalazioni          apertura, passaggio, chiusura, riapertura,
//                                   e dalla 0.44.0 le foto, una per richiesta
//   POST /api/segnalazioni-elenco   elenco, o storia di una segnalazione
//
// Due serrature, come per i flow: la chiave della funzione nell'indirizzo
// (`?code=`, authLevel 'function') e il codice di accesso nel corpo
// (`token`), che sta nelle impostazioni dell'app come TOKEN_SEGNALAZIONI.
// Il CORS lo fa la piattaforma (lo imposta lo script iniziale).
import { app } from '@azure/functions';
import { riceviPasso, leggi } from './regole.js';
import { creaArchivioSharePoint } from './sharepoint.js';
import { creaNotifiche } from './notifiche.js';
import { creaIscrizioniTabelle } from './tabelle.js';

let archivio = null;
const archivioVero = () => {
  if (!archivio) archivio = creaArchivioSharePoint();
  return archivio;
};

// Le notifiche (dalla 0.48.0, specifica §3): iscrizioni nella memoria tabelle
// dell'account che la Function App ha già (`AzureWebJobsStorage`), chiavi
// VAPID nelle impostazioni (VAPID_PUBBLICA, VAPID_PRIVATA, VAPID_SOGGETTO), che
// si generano al rilascio e non stanno nel repository. Senza, le notifiche non
// partono e lo dice il registro: le segnalazioni vanno avanti uguali.
let iscrizioni;
function notificheVere(registra) {
  if (iscrizioni === undefined) {
    try {
      iscrizioni = process.env.AzureWebJobsStorage ? creaIscrizioniTabelle(process.env.AzureWebJobsStorage) : null;
    } catch (e) {
      registra('notifiche_avvio', e);
      iscrizioni = null;
    }
  }
  return creaNotifiche({
    iscrizioni,
    chiavi: { pubblica: process.env.VAPID_PUBBLICA, privata: process.env.VAPID_PRIVATA, soggetto: process.env.VAPID_SOGGETTO },
    registra,
  });
}

async function corpoJson(richiesta) {
  try {
    return await richiesta.json();
  } catch {
    return null;
  }
}

app.http('segnalazioni', {
  methods: ['POST'],
  authLevel: 'function',
  route: 'segnalazioni',
  handler: async (richiesta, contesto) => {
    const dati = await corpoJson(richiesta);
    // La causa vera (per esempio «SharePoint GET 403») va nel log, non nella risposta.
    const registra = (passo, e) => contesto.error(`segnalazioni ${passo}: ${e && e.message}`);
    const esito = await riceviPasso(dati, archivioVero(), {
      token: process.env.TOKEN_SEGNALAZIONI,
      registra,
      notifiche: notificheVere(registra),
    });
    return { status: esito.stato, jsonBody: esito.corpo };
  },
});

app.http('segnalazioni-elenco', {
  methods: ['POST'],
  authLevel: 'function',
  route: 'segnalazioni-elenco',
  handler: async (richiesta, contesto) => {
    const dati = await corpoJson(richiesta);
    const registra = (passo, e) => contesto.error(`segnalazioni-elenco ${passo}: ${e && e.message}`);
    const esito = await leggi(dati, archivioVero(), {
      token: process.env.TOKEN_SEGNALAZIONI,
      registra,
      notifiche: notificheVere(registra),
    });
    // La foto intera (dalla 0.47.0) va in binario, col tipo deciso dai byte.
    // Niente cache condivise: è la foto di una segnalazione.
    if (esito.binario) {
      return {
        status: esito.stato,
        body: esito.binario,
        headers: { 'Content-Type': esito.tipo, 'Cache-Control': 'private, no-store' },
      };
    }
    return { status: esito.stato, jsonBody: esito.corpo };
  },
});
