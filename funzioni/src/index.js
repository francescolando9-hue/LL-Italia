// Le due funzioni del modulo Segnalazioni su Azure Functions (modello v4 per
// Node.js). Qui c'è solo il collegamento: leggere la richiesta, chiamare le
// regole (src/regole.js) con l'archivio SharePoint, rispondere. Le regole non
// stanno qui perché devono girare uguali nei collaudi.
//
//   POST /api/segnalazioni          apertura, passaggio, chiusura, riapertura,
//                                   e dalla 0.44.0 le foto, una per richiesta
//   POST /api/segnalazioni-elenco   elenco, o storia di una segnalazione
//   POST /api/stato-fatture         dalla 0.50.0: telefoni abilitati e lettura
//                                   della lista «Stato fatture», con la firma
//                                   del telefono (src/stato-fatture.js)
//
// Due serrature, come per i flow: la chiave della funzione nell'indirizzo
// (`?code=`, authLevel 'function') e il codice di accesso nel corpo
// (`token`), che sta nelle impostazioni dell'app come TOKEN_SEGNALAZIONI.
// Il CORS lo fa la piattaforma (lo imposta lo script iniziale).
import { app } from '@azure/functions';
import { riceviPasso, leggi } from './regole.js';
import { creaArchivioSharePoint, tokenSharePoint } from './sharepoint.js';
import { creaNotifiche } from './notifiche.js';
import { creaIscrizioniTabelle, creaTelefoniTabelle } from './tabelle.js';
import { creaStatoFatture, amministratoriDa } from './stato-fatture.js';
import { creaListaStatoFatture } from './lista-stato-fatture.js';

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

// --- Stato fatture (dalla 0.50.0, specifica 0.50.0 §3) -------------------------
// La terza serratura è la firma del telefono (src/stato-fatture.js). I telefoni
// stanno nella tabella `TelefoniStatoFatture` su `AzureWebJobsStorage`; la
// lista si legge con l'identità gestita, SOLO in lettura.
// Impostazioni: STATO_FATTURE_AMMINISTRATORI (impronte separate da virgola,
// scritte dal PC 24/7 al rilascio); facoltativa LISTA_STATO_FATTURE (il nome
// della lista, predefinito `StatoFatture`). Il token è TOKEN_SEGNALAZIONI.
let statoFatture = null;
function statoFattureVero() {
  if (!statoFatture) {
    const sito = String(process.env.SITO_URL || '').replace(/\/+$/, '');
    const lista = creaListaStatoFatture({
      sito,
      lista: process.env.LISTA_STATO_FATTURE || 'StatoFatture',
      idLista: process.env.LISTA_STATO_FATTURE_ID || '',
      chiama: async indirizzo => {
        const token = await tokenSharePoint(sito);
        const r = await fetch(indirizzo, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json;odata=nometadata' } });
        if (!r.ok) {
          // Il messaggio di SharePoint (per esempio la soglia) va nel registro.
          const testo = (await r.text().catch(() => '')).slice(0, 300);
          const e = new Error(`SharePoint GET ${r.status} ${testo}`);
          e.stato = r.status;
          throw e;
        }
        return r.json();
      },
    });
    statoFatture = creaStatoFatture({
      telefoni: creaTelefoniTabelle(process.env.AzureWebJobsStorage),
      lista,
      token: process.env.TOKEN_SEGNALAZIONI,
      amministratori: amministratoriDa(process.env.STATO_FATTURE_AMMINISTRATORI),
    });
  }
  return statoFatture;
}

app.http('stato-fatture', {
  methods: ['POST'],
  authLevel: 'function',
  route: 'stato-fatture',
  handler: async (richiesta, contesto) => {
    const dati = await corpoJson(richiesta);
    let esito;
    try {
      esito = await statoFattureVero().gestisci(dati, {
        // La causa vera va nel registro; il registro degli accessi dice chi ha
        // cercato cosa (non i risultati).
        registra: (passo, e) => contesto.error(`stato-fatture ${passo}: ${e && e.message}`),
        accesso: testo => contesto.log(`stato-fatture ${testo}`),
      });
    } catch (e) {
      contesto.error(`stato-fatture avvio: ${e && e.message}`);
      esito = { stato: 500, corpo: { esito: 'errore_avvio' } };
    }
    // Niente copie: né cache condivise né del browser.
    return { status: esito.stato, jsonBody: esito.corpo, headers: { 'Cache-Control': 'no-store' } };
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
