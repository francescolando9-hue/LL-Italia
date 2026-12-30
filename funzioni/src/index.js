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
// Unica eccezione, dalla 0.66.0: `accesso-invito`, senza chiave (più sotto).
// Il CORS lo fa la piattaforma (lo imposta lo script iniziale).
import { app } from '@azure/functions';
import { riceviPasso, leggi } from './regole.js';
import { creaArchivioSharePoint, tokenSharePoint } from './sharepoint.js';
import { creaArchivioSegnalazioni, posizioneDa, IMPOSTAZIONE_SEGNALAZIONI } from './archivio-segnalazioni.js';
import { creaDatabaseSegnalazioni } from './segnalazioni-database.js';
import { creaNotifiche } from './notifiche.js';
import {
  creaIscrizioniTabelle, creaTelefoniTabelle, creaTabella, TABELLA_TELEFONI,
} from './tabelle.js';
import { creaStatoFatture } from './stato-fatture.js';
import { creaListaStatoFatture } from './lista-stato-fatture.js';
import { creaListaValidazioni } from './lista-validazioni.js';
import { creaListaEsitiRighe } from './lista-esiti-righe.js';
import { creaLettoreCopie } from './copia-fattura.js';
import {
  creaIdentita, creaNonceTabella, amministratoriDa, TABELLE,
} from './identita.js';
import { creaAccesso } from './accesso.js';
import { creaPonte, SERVIZI_PONTE } from './ponte.js';
import { creaMagazzino } from './magazzino.js';
import { creaListeMagazzino } from './liste-magazzino.js';
import { conArchivioCarichi, creaDatabaseCarichi, IMPOSTAZIONE_CARICHI } from './carichi-database.js';
import { creaAnagraficaFornitori } from './anagrafica-fornitori.js';
import { creaSal, rispostaHttpSal } from './sal.js';
import { creaListeSal, decisioniAttiveDa, IMPOSTAZIONE_DECISIONI } from './liste-sal.js';
import { creaDecisioni } from './decisioni.js';
import { creaListeDecisioni, creaDatabaseDecisioni, creaArchivioDecisioni } from './liste-decisioni.js';
import { creaGiri } from './giri.js';
import { creaListeGiri, creaDatabaseGiri, creaArchivioGiri } from './liste-giri.js';
import { creaAccessoSql } from './dati-sql.js';
import { creaArchivioCorrezioni, creaDatabaseCorrezioni, IMPOSTAZIONE_CORREZIONI } from './correzioni-sal.js';
import { creaArchivioSal, creaDatabaseSal, IMPOSTAZIONE_ARCHIVIO } from './archivio-sal.js';
import { conArchivioFatture, creaDatabaseFatture, IMPOSTAZIONE_FATTURE } from './archivio-fatture.js';
import { creaArchivioGiroFatture } from './archivio-giro-fatture.js';
import { creaGiroFatture } from './giro-fatture.js';
import { creaDatabaseRiunione, riunioneAccesaDa, IMPOSTAZIONE_RIUNIONE } from './riunione-database.js';
import { creaRiunione } from './riunione.js';
import { conTrasferimento } from './trasferito.js';
conTrasferimento(app); // dalla 0.70.0: con TRASFERITO_A ogni funzione risponde 410 (src/trasferito.js)

// --- L'identità per dispositivo (dalla 0.57.0, specifica identità §3) -----------
// Tutte le tabelle sull'account che la Function App ha già (`AzureWebJobsStorage`),
// e si creano da sole alla prima scrittura: Persone, Dispositivi, Gestione,
// NonceFirme, UsiSenzaRegistrazione. `TelefoniStatoFatture` si legge soltanto,
// per la migrazione, e resta com'è. STATO_FATTURE_AMMINISTRATORI resta come
// avvio e scorta (§3, «Amministratore»). Nessuna impostazione nuova.
let identita = null;
function identitaVera() {
  if (!identita) {
    const conn = process.env.AzureWebJobsStorage;
    identita = creaIdentita({
      dispositivi: creaTelefoniTabelle(conn, { tabella: TABELLE.dispositivi }),
      vecchiTelefoni: creaTelefoniTabelle(conn, { tabella: TABELLA_TELEFONI }),
      persone: creaTabella(conn, { tabella: TABELLE.persone }),
      gestione: creaTabella(conn, { tabella: TABELLE.gestione }),
      senzaRegistrazione: creaTabella(conn, { tabella: TABELLE.senzaRegistrazione }),
      nonce: creaNonceTabella(creaTabella(conn, { tabella: TABELLE.nonce })),
      amministratori: amministratoriDa(process.env.STATO_FATTURE_AMMINISTRATORI),
    });
  }
  return identita;
}

// Senza la memoria tabelle l'identità non parte: le segnalazioni vanno avanti
// come prima della 0.57.0 (senza firma), e lo dice il registro.
function identitaOppureNiente(registra) {
  try {
    return identitaVera();
  } catch (e) {
    registra('identita_avvio', e);
    return null;
  }
}

let archivio = null;
const archivioVero = () => {
  if (!archivio) archivio = creaArchivioSharePoint();
  return archivio;
};

// Le segnalazioni: lista, fermo, fermo-database o database (SEGNALAZIONI_ARCHIVIO, src/archivio-segnalazioni.js).
// L'archivio qui sopra resta quello di SharePoint, che serve anche al Magazzino.
function archivioDelleSegnalazioni(registra) {
  return creaArchivioSegnalazioni({
    posizione: posizioneDa(process.env[IMPOSTAZIONE_SEGNALAZIONI], registra),
    lista: archivioVero,
    registra,
    // `task` non c'è ancora: finché manca, `database` tiene ferme le scritture.
    // 30 secondi e non 15: una foto intera viaggia dentro la richiesta.
    database: () => creaDatabaseSegnalazioni({
      interroga: creaAccessoSql({ server: process.env.DATI_SQL_SERVER, database: process.env.DATI_SQL_DB, scadenzaMs: 30000 }),
      registra,
    }),
  });
}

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

// Un file di SharePoint in byte, con l'identità gestita (copie leggibili delle
// fatture dalla 0.60.0, PDF inviati del SAL dalla 0.65.1). Il peso si controlla
// prima di leggere il corpo, quando SharePoint lo dice, e di nuovo dopo (chi
// chiama: src/copia-fattura.js).
function leggiFileSharePoint(sito) {
  return async (indirizzo, { massimo }) => {
    const token = await tokenSharePoint(sito);
    const r = await fetch(indirizzo, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) {
      const testo = (await r.text().catch(() => '')).slice(0, 300);
      const e = new Error(`SharePoint GET ${r.status} ${testo}`);
      e.stato = r.status;
      throw e;
    }
    const dichiarato = Number(r.headers.get('content-length') || 0);
    if (dichiarato > massimo) {
      const e = new Error(`file di ${dichiarato} byte`);
      e.troppoGrande = true;
      throw e;
    }
    return { byte: new Uint8Array(await r.arrayBuffer()) };
  };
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
    const esito = await riceviPasso(dati, archivioDelleSegnalazioni(registra), {
      token: process.env.TOKEN_SEGNALAZIONI,
      registra,
      notifiche: notificheVere(registra),
      identita: identitaOppureNiente(registra),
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
// La lista degli esiti per riga e se le sue colonne sono già state guardate in
// questa istanza (dalla 0.61.0: la lista è in assestamento fino al 09/12).
let listaRighe = null;
let righeGuardate = false;
// La lista delle fatture, da cui il giro fatture prende il numero di riga per i suoi collegamenti.
let listaFatture = null;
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
    // La lista delle validazioni (dalla 0.60.0), stesso sito e stessa identità:
    // lettura e scrittura di righe nuove, mai modifiche né cancellazioni.
    // Facoltativa LISTA_VALIDAZIONI_FATTURE (predefinito `ValidazioniFatture`).
    const validazioni = creaListaValidazioni({
      sito,
      lista: process.env.LISTA_VALIDAZIONI_FATTURE || 'ValidazioniFatture',
      chiama: async (indirizzo, { metodo = 'GET', corpo } = {}) => {
        const token = await tokenSharePoint(sito);
        const r = await fetch(indirizzo, {
          method: metodo,
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json;odata=nometadata',
            ...(corpo !== undefined ? { 'Content-Type': 'application/json;odata=nometadata' } : {}),
          },
          body: corpo === undefined ? undefined : JSON.stringify(corpo),
        });
        if (!r.ok) {
          const testo = (await r.text().catch(() => '')).slice(0, 300);
          const e = new Error(`SharePoint ${metodo} ${r.status} ${testo}`);
          e.stato = r.status;
          throw e;
        }
        const testo = await r.text();
        return testo ? JSON.parse(testo) : null;
      },
    });
    // Le copie leggibili (dalla 0.60.0): stesso sito e stessa identità, solo
    // lettura dalla raccolta CopieLeggibiliFatture. Il peso si controlla prima
    // di leggere il corpo, quando SharePoint lo dice, e di nuovo dopo.
    const copie = creaLettoreCopie({ sito, chiama: leggiFileSharePoint(sito) });
    // Gli esiti per riga (dalla 0.61.0): stesso sito e stessa identità, sola
    // lettura. Li scrive il giro delle Fatture. Facoltativa
    // LISTA_ESITI_RIGHE_FATTURE (predefinito `EsitiRigheFatture`).
    const righe = creaListaEsitiRighe({
      sito,
      lista: process.env.LISTA_ESITI_RIGHE_FATTURE || 'EsitiRigheFatture',
      chiama: async indirizzo => {
        const token = await tokenSharePoint(sito);
        const r = await fetch(indirizzo, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json;odata=nometadata' } });
        if (!r.ok) {
          const testo = (await r.text().catch(() => '')).slice(0, 300);
          const e = new Error(`SharePoint GET ${r.status} ${testo}`);
          e.stato = r.status;
          // Retry-After: secondi, oppure una data HTTP.
          const dopo = r.headers.get('retry-after');
          if (dopo !== null) {
            const s = /^[0-9]+$/.test(dopo.trim()) ? Number(dopo) : Math.max(0, Math.ceil((Date.parse(dopo) - Date.now()) / 1000));
            if (Number.isFinite(s)) e.riprovaDopo = s;
          }
          throw e;
        }
        return r.json();
      },
    });
    // FATTURE_ARCHIVIO (facoltativa): `database` legge e scrive nello schema `fatture`
    // (src/archivio-fatture.js); `fermo` legge dalle liste e non scrive; assente = le liste.
    const archivioScelto = conArchivioFatture({
      archivio: process.env[IMPOSTAZIONE_FATTURE],
      liste: { lista, validazioni, righe },
      database: () => creaDatabaseFatture({ interroga: creaAccessoSql({ server: process.env.DATI_SQL_SERVER, database: process.env.DATI_SQL_DB }), sito }),
    });
    listaRighe = archivioScelto.righe;
    listaFatture = archivioScelto.lista;
    statoFatture = creaStatoFatture({
      identita: identitaVera(),
      ...archivioScelto,
      copie,
      anagrafica: anagraficaVera(),
      token: process.env.TOKEN_SEGNALAZIONI,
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
      const servizio = statoFattureVero();
      // Al primo avvio dell'istanza: le colonne che mancano in EsitiRigheFatture,
      // per nome, nel registro (nessun dato delle fatture). La risposta non aspetta
      // altro che questa lettura dei campi, una volta per istanza.
      if (!righeGuardate && listaRighe) {
        righeGuardate = true;
        try {
          await listaRighe.controllaCampi();
          contesto.log('stato-fatture righe_avvio: colonne di EsitiRigheFatture tutte presenti');
          if (listaRighe.chiaveIndicizzata()) contesto.log('stato-fatture righe_avvio: Chiave indicizzata');
          else contesto.error('stato-fatture righe_avvio: Chiave NON indicizzata in EsitiRigheFatture (il filtro rischia la soglia delle 5.000 righe)');
        } catch (e) {
          contesto.error(`stato-fatture righe_avvio: ${e && e.message}`);
        }
      }
      esito = await servizio.gestisci(dati, {
        // La causa vera va nel registro; il registro degli accessi dice chi ha
        // cercato cosa (non i risultati).
        registra: (passo, e) => contesto.error(`stato-fatture ${passo}: ${e && e.message}`),
        accesso: testo => contesto.log(`stato-fatture ${testo}`),
      });
    } catch (e) {
      contesto.error(`stato-fatture avvio: ${e && e.message}`);
      esito = { stato: 500, corpo: { esito: 'errore_avvio' } };
    }
    // Niente copie: né cache condivise né del browser. Il PDF (azione `copia`)
    // va in binario, da mostrare nella pagina e non da salvare.
    if (esito.binario) {
      return {
        status: esito.stato,
        body: esito.binario,
        headers: { 'Content-Type': esito.tipo, 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff' },
      };
    }
    return { status: esito.stato, jsonBody: esito.corpo, headers: { 'Cache-Control': 'no-store' } };
  },
});

// --- Magazzino (dalla 0.62.0, consegna §B) ----------------------------------------
// Stesso indirizzo delle altre con `magazzino` al posto di `segnalazioni-elenco`,
// stessa chiave (`?code=`) e stesso codice. Sola lettura di Ordini, OrdiniRighe,
// BolleInArrivo e Carichi sul sito Cantieri LL, con l'identità gestita (src/
// liste-magazzino.js). I nomi delle liste sono quelli veri, scritti nel codice.
// Impostazione facoltativa MAGAZZINO_CARICHI: `database` legge i carichi da
// magazzino.Carichi (src/carichi-database.js, ruolo magazzino_app); assente o `lista`
// = la lista, come prima; un altro valore è un errore nella vista.
let magazzinoFunzione = null;
// L'anagrafica dei fornitori (dalla 0.83.0), una per Magazzino, Stato fatture e SAL: così si
// legge una volta sola. Sola lettura, col ruolo che la Function App ha già.
let anagrafica = null;
function anagraficaVera() {
  if (!anagrafica) anagrafica = creaAnagraficaFornitori({ interroga: creaAccessoSql({ server: process.env.DATI_SQL_SERVER, database: process.env.DATI_SQL_DB }) });
  return anagrafica;
}
function magazzinoVero() {
  if (!magazzinoFunzione) {
    const sito = String(process.env.SITO_URL || '').replace(/\/+$/, '');
    const liste = creaListeMagazzino({
      sito,
      chiama: async indirizzo => {
        const token = await tokenSharePoint(sito);
        const r = await fetch(indirizzo, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json;odata=nometadata' } });
        if (!r.ok) {
          const testo = (await r.text().catch(() => '')).slice(0, 300);
          const e = new Error(`SharePoint GET ${r.status} ${testo}`);
          e.stato = r.status;
          const dopo = r.headers.get('retry-after');
          if (dopo !== null) {
            const s = /^[0-9]+$/.test(dopo.trim()) ? Number(dopo) : Math.max(0, Math.ceil((Date.parse(dopo) - Date.now()) / 1000));
            if (Number.isFinite(s)) e.riprovaDopo = s;
          }
          throw e;
        }
        return r.json();
      },
      // La foto della bolla (dalla 0.66.7): il lettore dei file che c'è già.
      scarica: fileRef => archivioVero().scaricaFile(fileRef),
    });
    const conCarichi = conArchivioCarichi({
      archivio: process.env[IMPOSTAZIONE_CARICHI],
      liste,
      database: () => creaDatabaseCarichi({ interroga: creaAccessoSql({ server: process.env.DATI_SQL_SERVER, database: process.env.DATI_SQL_DB }) }),
    });
    magazzinoFunzione = creaMagazzino({ identita: identitaVera(), liste: conCarichi, anagrafica: anagraficaVera(), token: process.env.TOKEN_SEGNALAZIONI });
  }
  return magazzinoFunzione;
}

app.http('magazzino', {
  methods: ['POST'],
  authLevel: 'function',
  route: 'magazzino',
  handler: async (richiesta, contesto) => {
    const dati = await corpoJson(richiesta);
    let esito;
    try {
      esito = await magazzinoVero().gestisci(dati, {
        registra: (passo, e) => contesto.error(`magazzino ${passo}: ${e && e.message}`),
        // Chi ha guardato quale cantiere (non i risultati).
        accesso: testo => contesto.log(`magazzino ${testo}`),
      });
    } catch (e) {
      contesto.error(`magazzino avvio: ${e && e.message}`);
      esito = { stato: 500, corpo: { esito: 'errore_avvio' } };
    }
    // La foto di una bolla (azione `foto`, dalla 0.66.7) va in binario, col tipo
    // deciso dai byte: da mostrare nella pagina, niente cache.
    if (esito.binario) {
      return {
        status: esito.stato,
        body: esito.binario,
        headers: { 'Content-Type': esito.tipo, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
      };
    }
    return { status: esito.stato, jsonBody: esito.corpo, headers: { 'Cache-Control': 'no-store' } };
  },
});

// --- SAL (dalla 0.63.0, consegna 0.63.0 §1–6) -------------------------------------
// Stesso indirizzo delle altre con `sal` al posto di `segnalazioni-elenco`, stessa
// chiave (`?code=`) e stesso codice. Le quattro liste del SAL sul sito Cantieri LL,
// con l'identità gestita, tutte da QUESTO `chiama` (src/liste-sal.js): lettura di
// ConteggiSal e RigheConteggiSal, righe nuove in ValidazioniSal e RichiesteGiroSal.
// Impostazione facoltativa SAL_LISTE: `esercizio` per le liste vere; senza, le
// gemelle «…Prova» (le vere si accendono solo col sì di Francesco).
let salFunzione = null;
function salVero() {
  if (!salFunzione) {
    const sito = String(process.env.SITO_URL || '').replace(/\/+$/, '');
    const lista = creaListeSal({
      sito,
      modalita: process.env.SAL_LISTE || 'prova',
      // SAL_DECISIONI_IMPORTO (dalla 0.65.1, facoltativa): `attiva` quando il
      // giro dei SAL conosce `Pagamento` e «Rimandata» (src/liste-sal.js). Senza,
      // si paga solo il dichiarato e «riferimento» e «rimandata» rispondono 409.
      decisioniImporto: decisioniAttiveDa(process.env[IMPOSTAZIONE_DECISIONI]),
      chiama: async (indirizzo, { metodo = 'GET', corpo } = {}) => {
        const token = await tokenSharePoint(sito);
        const r = await fetch(indirizzo, {
          method: metodo,
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json;odata=nometadata',
            ...(corpo !== undefined ? { 'Content-Type': 'application/json;odata=nometadata' } : {}),
          },
          body: corpo === undefined ? undefined : JSON.stringify(corpo),
        });
        if (!r.ok) {
          const testo = (await r.text().catch(() => '')).slice(0, 300);
          const e = new Error(`SharePoint ${metodo} ${r.status} ${testo}`);
          e.stato = r.status;
          throw e;
        }
        const testo = await r.text();
        return testo ? JSON.parse(testo) : null;
      },
      // «Apri il PDF» (dalla 0.65.1): i PDF inviati, in byte, solo dalla
      // raccolta EmissioniSal dello stesso sito (il controllo è in src/liste-sal.js).
      leggiBinario: leggiFileSharePoint(sito),
    });
    // SAL_ARCHIVIO (facoltativa): `database` legge e scrive le righe dei SAL nello schema `sal`
    // (src/archivio-sal.js); `fermo` legge dalle liste e non scrive; assente = le liste, come sopra;
    // un valore sconosciuto risponde 503. EmissioniSal resta su SharePoint.
    const liste = creaArchivioSal({
      archivio: process.env[IMPOSTAZIONE_ARCHIVIO],
      lista,
      database: () => creaDatabaseSal({
        interroga: creaAccessoSql({ server: process.env.DATI_SQL_SERVER, database: process.env.DATI_SQL_DB }),
        posta: lista,
        decisioniImporto: decisioniAttiveDa(process.env[IMPOSTAZIONE_DECISIONI]),
      }),
    });
    // SAL_EXCEL_CONDIVISIONE (dalla 0.63.1, facoltativa): la condivisione del server
    // dietro l'unità di rete, scritta come in Esplora file (due barre rovesce, il
    // server, una barra, la condivisione). C'è: da PC compare «Apri in
    // Excel»; si toglie (o vale `no`): il tasto si nasconde, senza un rilascio.
    // SAL_CORREZIONI (modulo rifatto, facoltativa): `database` accende le correzioni delle
    // righe sul database (schema `sal`, src/correzioni-sal.js, sempre da src/dati-sql.js);
    // assente o altro: spente, e il modulo resta quello di prima. In esercizio solo dopo la
    // misura della rete privata e il sì di Francesco.
    const correzioni = creaArchivioCorrezioni({
      archivio: process.env[IMPOSTAZIONE_CORREZIONI],
      database: () => creaDatabaseCorrezioni({ interroga: creaAccessoSql({ server: process.env.DATI_SQL_SERVER, database: process.env.DATI_SQL_DB }) }),
    });
    salFunzione = creaSal({
      identita: identitaVera(), liste, anagrafica: anagraficaVera(), token: process.env.TOKEN_SEGNALAZIONI, excel: process.env.SAL_EXCEL_CONDIVISIONE || '', correzioni,
    });
  }
  return salFunzione;
}

app.http('sal', {
  methods: ['POST'],
  authLevel: 'function',
  route: 'sal',
  handler: async (richiesta, contesto) => {
    const dati = await corpoJson(richiesta);
    let esito;
    try {
      esito = await salVero().gestisci(dati, {
        registra: (passo, e) => contesto.error(`sal ${passo}: ${e && e.message}`),
        // Chi ha guardato o validato quale conteggio (non prezzi né importi).
        accesso: testo => contesto.log(`sal ${testo}`),
      });
    } catch (e) {
      contesto.error(`sal avvio: ${e && e.message}`);
      esito = { stato: 500, corpo: { esito: 'errore_avvio' } };
    }
    // Il PDF inviato (azione `pdf-inviato`, dalla 0.65.1) in binario, come la
    // copia delle fatture; tutto `no-store` (src/sal.js, rispostaHttpSal).
    return rispostaHttpSal(esito);
  },
});

// --- Decisioni (dalla 0.64.0, consegna 0.64.0 parte A) ----------------------------
// Stesso indirizzo delle altre con `decisioni` al posto di `segnalazioni-elenco`,
// stessa chiave (`?code=`) e stesso codice. La lista «Decisioni» sul sito
// Cantieri LL, con l'identità gestita, tutta da src/liste-decisioni.js.
// Impostazione facoltativa DECISIONI_LISTE: `esercizio` per la lista vera; senza,
// la gemella «DecisioniProva» (la vera si accende solo col sì di Francesco).
// Il filtro per persona lo fa src/decisioni.js: a ognuno solo le sue.
// Dalla 0.68.0: DECISIONI_ARCHIVIO=database legge le decisioni e scrive le risposte in
// `decisioni.Decisioni` (src/dati-sql.js, token dell'identità gestita, ruolo
// decisioni_app); assente o `lista` = la lista, come prima. Una casa sola.
let decisioniFunzione = null;
function decisioniVere() {
  if (!decisioniFunzione) {
    const sito = String(process.env.SITO_URL || '').replace(/\/+$/, '');
    const liste = creaArchivioDecisioni({
      archivio: process.env.DECISIONI_ARCHIVIO,
      database: () => creaDatabaseDecisioni({
        interroga: creaAccessoSql({ server: process.env.DATI_SQL_SERVER, database: process.env.DATI_SQL_DB }),
      }),
      lista: () => creaListeDecisioni({
        sito,
        modalita: process.env.DECISIONI_LISTE || 'prova',
        chiama: async (indirizzo, { metodo = 'GET', corpo, intestazioni = {} } = {}) => {
          const token = await tokenSharePoint(sito);
          const r = await fetch(indirizzo, {
            method: metodo,
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'application/json;odata=nometadata',
              ...(corpo !== undefined ? { 'Content-Type': 'application/json;odata=nometadata' } : {}),
              ...intestazioni,
            },
            body: corpo === undefined ? undefined : JSON.stringify(corpo),
          });
          if (!r.ok) {
            const testo = (await r.text().catch(() => '')).slice(0, 300);
            const e = new Error(`SharePoint ${metodo} ${r.status} ${testo}`);
            e.stato = r.status;
            throw e;
          }
          const testo = await r.text();
          return testo ? JSON.parse(testo) : null;
        },
      }),
    });
    decisioniFunzione = creaDecisioni({ identita: identitaVera(), liste, token: process.env.TOKEN_SEGNALAZIONI });
  }
  return decisioniFunzione;
}

app.http('decisioni', {
  methods: ['POST'],
  authLevel: 'function',
  route: 'decisioni',
  handler: async (richiesta, contesto) => {
    const dati = await corpoJson(richiesta);
    let esito;
    try {
      esito = await decisioniVere().gestisci(dati, {
        registra: (passo, e) => contesto.error(`decisioni ${passo}: ${e && e.message}`),
        // Chi ha letto o risposto (numeri e id, mai il testo delle decisioni).
        accesso: testo => contesto.log(`decisioni ${testo}`),
      });
    } catch (e) {
      contesto.error(`decisioni avvio: ${e && e.message}`);
      esito = { stato: 500, corpo: { esito: 'errore_avvio' } };
    }
    return { status: esito.stato, jsonBody: esito.corpo, headers: { 'Cache-Control': 'no-store' } };
  },
});

// --- Giro di codifica e autorizzazione delle fatture, e «Da pagare» (dalla 0.71.0) ---
// Decisioni di Francesco del 17/12/2026 22:1x: la decisione nasce nell'app e il giro
// delle Fatture la registra (schema `fatture` di LLItaliaDati, src/archivio-giro-fatture.js,
// ruolo fatture_app: legge, e scrive solo le decisioni e le richieste); autorizza solo
// chi ha Supervisiona; la contabilità vede solo «Da pagare». Le copie leggibili dalla
// raccolta CopieLeggibiliFatture, come lo Stato fatture. Le tabelle le crea il giro delle
// Fatture: finché non ci sono, `conta` risponde senza e il resto dice `tabella_non_trovata`.
let giroFattureFunzione = null;
function giroFattureVero() {
  if (!giroFattureFunzione) {
    const sito = String(process.env.SITO_URL || '').replace(/\/+$/, '');
    const archivio = creaArchivioGiroFatture({
      interroga: creaAccessoSql({ server: process.env.DATI_SQL_SERVER, database: process.env.DATI_SQL_DB }),
    });
    const copie = sito ? creaLettoreCopie({ sito, chiama: leggiFileSharePoint(sito) }) : null;
    // Le notifiche (chiusura del giro) con il registro della funzione.
    const notifiche = { avvisa: (nome, m) => notificheVere((passo, e) => console.error(`giro-fatture ${passo}: ${e && e.message}`)).avvisa(nome, m) };
    giroFattureFunzione = creaGiroFatture({
      identita: identitaVera(), archivio, copie, notifiche, token: process.env.TOKEN_SEGNALAZIONI,
      statoFatture: async chiavi => { statoFattureVero(); return listaFatture.perChiavi(chiavi); },
    });
  }
  return giroFattureFunzione;
}

app.http('giro-fatture', {
  methods: ['POST'],
  authLevel: 'function',
  route: 'giro-fatture',
  handler: async (richiesta, contesto) => {
    const dati = await corpoJson(richiesta);
    let esito;
    try {
      esito = await giroFattureVero().gestisci(dati, {
        registra: (passo, e) => contesto.error(`giro-fatture ${passo}: ${e && e.message}`),
        // Chi ha letto o deciso (numeri e id, mai fornitori né importi).
        accesso: testo => contesto.log(`giro-fatture ${testo}`),
      });
    } catch (e) {
      contesto.error(`giro-fatture avvio: ${e && e.message}`);
      esito = { stato: 500, corpo: { esito: 'errore_avvio' } };
    }
    if (esito.binario) {
      return {
        status: esito.stato,
        body: esito.binario,
        headers: { 'Content-Type': esito.tipo, 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff' },
      };
    }
    return { status: esito.stato, jsonBody: esito.corpo, headers: { 'Cache-Control': 'no-store' } };
  },
});

// --- Foto «Per la riunione» ---------------------------------------------------------
// Decisione di Francesco del 29/12/2026. Stesso indirizzo delle altre con `riunione` al
// posto di `segnalazioni-elenco`, stessa chiave (`?code=`) e stesso codice. Il segno sta
// nel database (schema `riunione`, ruolo riunione_app); la foto resta nella raccolta, e si
// legge con l'identità gestita. Impostazione facoltativa RIUNIONE_FOTO: `database` accende;
// senza, o con un altro valore, la funzione risponde `spento` e l'app non mostra niente.
// Si legge a ogni richiesta; con lo spento non si apre né il database né SharePoint.
app.http('riunione', {
  methods: ['POST'],
  authLevel: 'function',
  route: 'riunione',
  handler: async (richiesta, contesto) => {
    const dati = await corpoJson(richiesta);
    const registra = (passo, e) => contesto.error(`riunione ${passo}: ${e && e.message}`);
    let esito;
    try {
      const accesa = riunioneAccesaDa(process.env[IMPOSTAZIONE_RIUNIONE], registra);
      esito = await creaRiunione({
        accesa,
        identita: accesa ? identitaVera() : null,
        archivio: accesa ? creaDatabaseRiunione({ interroga: creaAccessoSql({ server: process.env.DATI_SQL_SERVER, database: process.env.DATI_SQL_DB }) }) : null,
        raccolta: accesa ? archivioVero() : null,
        token: process.env.TOKEN_SEGNALAZIONI,
      }).gestisci(dati, { registra, accesso: testo => contesto.log(`riunione ${testo}`) });
    } catch (e) {
      registra('avvio', e);
      esito = { stato: 500, corpo: { esito: 'errore_avvio' } };
    }
    // La foto intera in binario, da mostrare nella pagina e non da salvare.
    if (esito.binario) {
      return {
        status: esito.stato,
        body: esito.binario,
        headers: { 'Content-Type': esito.tipo, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
      };
    }
    return { status: esito.stato, jsonBody: esito.corpo, headers: { 'Cache-Control': 'no-store' } };
  },
});

// --- Accesso e gestionale (dalla 0.57.0) ------------------------------------------
// Stesso indirizzo delle altre con `accesso` al posto di `segnalazioni-elenco`,
// stessa chiave (`?code=`) e stesso codice: niente da rifare sui telefoni.
let accessoFunzione = null;
// INVITO_CHIAVE_FUNZIONI (dalla 0.66.0): la chiave della funzione che i
// dispositivi usano (`?code=`), consegnata da `accesso-invito` al dispositivo
// che riscatta un invito. La scrive Francesco con
// `node funzioni/strumenti/imposta-chiave-invito.js`, che la legge da Azure.
const accessoVero = () => {
  if (!accessoFunzione) {
    accessoFunzione = creaAccesso({
      identita: identitaVera(), token: process.env.TOKEN_SEGNALAZIONI, collegamento: { chiave: process.env.INVITO_CHIAVE_FUNZIONI || '' },
    });
  }
  return accessoFunzione;
};
app.http('accesso', {
  methods: ['POST'],
  authLevel: 'function',
  route: 'accesso',
  handler: async (richiesta, contesto) => {
    const dati = await corpoJson(richiesta);
    let esito;
    try {
      esito = await accessoVero().gestisci(dati, { registra: (passo, e) => contesto.error(`accesso ${passo}: ${e && e.message}`) });
    } catch (e) {
      contesto.error(`accesso avvio: ${e && e.message}`);
      esito = { stato: 500, corpo: { esito: 'errore_avvio' } };
    }
    return { status: esito.stato, jsonBody: esito.corpo, headers: { 'Cache-Control': 'no-store' } };
  },
});

// --- Riscatto di un invito (dalla 0.66.0) -------------------------------------------
// La sola funzione SENZA chiave (`anonymous`): il link dell'invito non porta più
// la chiave delle funzioni né il codice di accesso. Fa due cose
// (src/accesso.js, `riscatta`): `accetta` con il segreto dell'invito nel corpo
// firmato, e nella risposta di un riscatto riuscito consegna chiave e codice;
// dalla 0.66.2 `rinnova`, la ripresa del collegamento di un dispositivo già
// registrato dopo un cambio di chiave o di codice (la chiave vecchia Azure la
// rifiuta prima del codice: per questo sta qui, senza chiave). Ogni tentativo
// va nel log della funzione, senza segreti.
app.http('accesso-invito', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'accesso-invito',
  handler: async (richiesta, contesto) => {
    const dati = await corpoJson(richiesta);
    let esito;
    try {
      esito = await accessoVero().riscatta(dati, {
        registra: (passo, e) => contesto.error(`accesso-invito ${passo}: ${e && e.message}`),
        accesso: testo => contesto.log(`accesso-invito ${testo}`),
      });
    } catch (e) {
      contesto.error(`accesso-invito avvio: ${e && e.message}`);
      esito = { stato: 500, corpo: { esito: 'errore_avvio' } };
    }
    return { status: esito.stato, jsonBody: esito.corpo, headers: { 'Cache-Control': 'no-store' } };
  },
});

// --- Ponti di Bolle e Foto (dalla 0.58.0) -----------------------------------------
// Stesso indirizzo delle altre con `bolle` o `foto` al posto di
// `segnalazioni-elenco`, stessa chiave (`?code=`) e stesso codice
// (TOKEN_SEGNALAZIONI). Gli URL firmati dei flow e i loro token sono nelle
// impostazioni dell'app Azure, nomi nuovi della 0.58.0:
//   PONTE_BOLLE_FLOW_URL, PONTE_BOLLE_FLOW_TOKEN, PONTE_FOTO_FLOW_URL, PONTE_FOTO_FLOW_TOKEN.
// Senza, il ponte risponde 503 `ponte_non_configurato` e l'app, se ha ancora
// l'indirizzo del flow, manda diretta come prima.
for (const servizio of SERVIZI_PONTE) {
  const prefisso = `PONTE_${servizio.toUpperCase()}_FLOW`;
  app.http(servizio, {
    methods: ['POST'],
    authLevel: 'function',
    route: servizio,
    handler: async (richiesta, contesto) => {
      const dati = await corpoJson(richiesta);
      const registra = (passo, e) => contesto.error(`${servizio} ${passo}: ${e && e.message}`);
      let esito;
      try {
        // Si crea a ogni richiesta (costa niente): un'identità che non è
        // partita una volta non resta in memoria come «assente».
        const ponte = creaPonte({
          servizio,
          token: process.env.TOKEN_SEGNALAZIONI,
          flow: { url: process.env[`${prefisso}_URL`] || '', token: process.env[`${prefisso}_TOKEN`] || '' },
          identita: identitaOppureNiente(registra),
        });
        esito = await ponte.gestisci(dati, { registra });
      } catch (e) {
        registra('avvio', e);
        esito = { stato: 500, corpo: { esito: 'errore_avvio' } };
      }
      if (esito.testo !== undefined) {
        return { status: esito.stato, body: esito.testo, headers: esito.tipo ? { 'Content-Type': esito.tipo } : {} };
      }
      return { status: esito.stato, jsonBody: esito.corpo };
    },
  });
}

app.http('segnalazioni-elenco', {
  methods: ['POST'],
  authLevel: 'function',
  route: 'segnalazioni-elenco',
  handler: async (richiesta, contesto) => {
    const dati = await corpoJson(richiesta);
    const registra = (passo, e) => contesto.error(`segnalazioni-elenco ${passo}: ${e && e.message}`);
    const esito = await leggi(dati, archivioDelleSegnalazioni(registra), {
      token: process.env.TOKEN_SEGNALAZIONI,
      registra,
      notifiche: notificheVere(registra),
      identita: identitaOppureNiente(registra),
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

// --- Stato dei giri (dalla 0.64.0, consegna 0.64.0 parte B §1) ---------------------
// Stesso indirizzo delle altre con `giri` al posto di `segnalazioni-elenco`, stessa
// chiave (`?code=`) e stesso codice. Legge la lista GiriEsiti (o la gemella
// GiriEsitiProva, finché GIRI_LISTE non vale `esercizio`) con l'identità gestita,
// da QUESTO `chiama` (src/liste-giri.js). Solo lettura, solo per chi amministra.
let giriFunzione = null;
function giriVero() {
  if (!giriFunzione) {
    const sito = String(process.env.SITO_URL || '').replace(/\/+$/, '');
    // Dalla 0.67.0: GIRI_ARCHIVIO=database legge `giri.Esiti` (src/dati-sql.js, token
    // dell'identità gestita per il database); assente o `lista` = la lista di prima.
    const liste = creaArchivioGiri({
      archivio: process.env.GIRI_ARCHIVIO,
      database: () => creaDatabaseGiri({
        interroga: creaAccessoSql({ server: process.env.DATI_SQL_SERVER, database: process.env.DATI_SQL_DB }),
      }),
      lista: () => creaListeGiri({
        sito,
        modalita: process.env.GIRI_LISTE || 'prova',
        chiama: async indirizzo => {
          const token = await tokenSharePoint(sito);
          const r = await fetch(indirizzo, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json;odata=nometadata' } });
          if (!r.ok) {
            const e = new Error(`SharePoint GET ${r.status} ${(await r.text().catch(() => '')).slice(0, 300)}`);
            e.stato = r.status;
            throw e;
          }
          const testo = await r.text();
          return testo ? JSON.parse(testo) : null;
        },
      }),
    });
    giriFunzione = creaGiri({ identita: identitaVera(), liste, token: process.env.TOKEN_SEGNALAZIONI });
  }
  return giriFunzione;
}

app.http('giri', {
  methods: ['POST'],
  authLevel: 'function',
  route: 'giri',
  handler: async (richiesta, contesto) => {
    const dati = await corpoJson(richiesta);
    let esito;
    try {
      esito = await giriVero().gestisci(dati, {
        registra: (passo, e) => contesto.error(`giri ${passo}: ${e && e.message}`),
        accesso: testo => contesto.log(`giri ${testo}`),
      });
    } catch (e) {
      contesto.error(`giri avvio: ${e && e.message}`);
      esito = { stato: 500, corpo: { esito: 'errore_avvio' } };
    }
    return { status: esito.stato, jsonBody: esito.corpo, headers: { 'Cache-Control': 'no-store' } };
  },
});
