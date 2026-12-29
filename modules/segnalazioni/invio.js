// Invio dei passi alla funzione `segnalazioni` e lettura dell'elenco dalla
// funzione `segnalazioni-elenco` (Azure Functions, codice in `funzioni/`).
//
// Il contratto lo fissano le regole del server (`funzioni/src/regole.js`), che il
// collaudo 29 fa girare contro l'app; nato col testo dei flow del 20/11/2026, ed
// è questo: POST JSON, un passo per richiesta. Dalla 0.44.0 il passo parte
// senza foto e ogni foto è una richiesta sua, azione `foto`, con una foto JPEG
// in base64, `idPasso` e operatore e data del passo; niente limite di foto. I
// passi rimasti in coda da una 0.43.x partono ancora con le loro foto dentro,
// come allora. Le risposte:
//   200 ok / gia_presente           → il passo (o la foto) è registrato
//   409 segnalazione_sconosciuta    → se l'apertura è ancora in coda si riprova;
//                                     altrimenti «Non registrato» (0.49.1)
//   409 gia_chiusa, gia_aperta;     → il passo NON si registrerà mai così com'è:
//       403 operatore_non_ammesso     non si ritenta, si dice all'operatore
//   altro                           → errore, resta in coda e si ritenta
import * as coda from './coda.js';
import {
  impostazioniSegnalazioni, normalizzaEndpoint, salvaElenco, elencoSalvato, salvaStoria, storiaSalvata, segnaCambiate,
} from './impostazioni.js';
import { impostazioniApp } from '../../core/impostazioni.js';
import { versioneApp } from '../../core/versione.js';
import { spiegazioneStato } from '../../core/errori.js';
import { nascondiTecnico, FRASE_ELENCO_NON_AGGIORNATO } from '../../core/tecnico.js';
import { FRASI_RIGA } from '../../core/riga-errore.js';
import { idDispositivo } from '../../core/dispositivo.js';
import {
  conFirma, effettiRifiutoIdentita, rifiutoLettura, personaDelDispositivo,
} from '../../core/accesso.js';
import { creaMotore, eGiaPresente, fetchConScadenza, messaggioScaduto } from '../../core/coda-invio.js';

// I rifiuti che non cambiano ritentando: un passo così, rimandato all'infinito,
// consumerebbe batteria e terrebbe acceso «in errore» per sempre.
export const RIFIUTI_DEFINITIVI = {
  gia_chiusa: 'Non accettato: la segnalazione era già chiusa.',
  gia_aperta: 'Non accettato: la segnalazione era già aperta.',
  // Dalla 0.44.0 il server non lo manda più; resta per un rifiuto di una 0.43.x
  // ancora fra i «Non registrati» di un telefono aggiornato.
  troppe_foto: 'Non accettato: la segnalazione ha già 3 foto.',
  operatore_non_ammesso: 'Non accettato: non puoi aprire o riaprire segnalazioni. Chiedi a Francesco.',
  // Dalla 0.62.0: da un dispositivo registrato il destinatario lo controlla il
  // server sulle persone del gestionale.
  chiusura_non_ammessa: 'Non chiusa: non puoi chiuderla tu. Passala a chi può chiudere.',
  destinatario_non_ammesso: 'Non accettato: la persona scelta non riceve segnalazioni. Scegline un\'altra.',
  // Lo decide il telefono, non il server: la foto di un'apertura rifiutata non
  // parte, perché cercherebbe per sempre una segnalazione che non c'è.
  passo_non_registrato: 'Foto non inviata: la segnalazione non è stata aperta.',
  // Dalla 0.48.0, il to do (specifica §2). Il primo lo decide il telefono: il
  // passo del to do è stato rifiutato, e il to do cercherebbe per sempre un
  // passo che non c'è. Il secondo lo dicono le funzioni (un cantiere senza
  // piano in Planner): il telefono non lo manda, ma un elemento rimasto in
  // coda o un elenco cambiato sul server possono arrivarci.
  todo_passo_rifiutato: 'To do non creato: il passaggio non è stato accettato.',
  todo_non_previsto: 'To do non creato: il cantiere non ha ancora un cronoprogramma: avvisa Francesco.',
  // Dalla 0.55.0: il telefono non lo accoda, ma un elemento rimasto in coda può arrivarci.
  todo_riunione: 'To do non creato: tocca alla Riunione, che non riceve to do.',
  // Dalla 0.49.1, lo decide il telefono: il server non conosce la segnalazione
  // e la sua apertura non è più nella coda di questo telefono (inviata, o mai
  // stata qui). Succede quando la segnalazione è stata tolta in ufficio.
  segnalazione_tolta: 'Non accettato: la segnalazione non c\'è più in ufficio.',
};

// I rifiuti dell'identità (dalla 0.57.0): si ritenta, perché non dipendono dal
// passo ma dal dispositivo, e Francesco può rimediare dal gestionale. Una
// frase per caso (il collaudo 49 controlla che ogni esito abbia la sua).
export const RIFIUTI_IDENTITA = {
  modulo_spento: 'Le segnalazioni sono spente per te: chiedi a Francesco. Riparte quando le riaccende.',
  solo_registrati: 'Dispositivo non registrato: registralo dalle impostazioni. Resta in coda.',
  dispositivo_non_registrato: 'Dispositivo non più registrato: riparte da sola.',
  telefono_sconosciuto: 'Dispositivo non riconosciuto: riparte da sola.',
  firma_non_valida: 'Dispositivo non riconosciuto dal servizio: riparte da sola.',
  istante_fuori_finestra: 'L\'ora del dispositivo è sbagliata: correggila e riparte.',
  nonce_ripetuto: 'Invio doppio scartato: riparte da sola.',
};

// La frase di un rifiuto dell'identità, o ''. Un dispositivo che il server non
// riconosce più si segna non registrato: il tentativo dopo parte senza firma.
export function rifiutoIdentita(esito, firmato) {
  if (!RIFIUTI_IDENTITA[esito]) return '';
  effettiRifiutoIdentita(esito, firmato);
  return RIFIUTI_IDENTITA[esito];
}

// L'apertura di questa segnalazione aspetta ancora di partire da questo
// telefono? Una inviata (anche rifiutata) non conta: o il server la conosce,
// o non la conoscerà mai.
export const aperturaInCoda = (idSegnalazione, elementi) => elementi.some(r => r.azione === 'apertura'
  && r.idSegnalazione === idSegnalazione && r.stato !== 'inviata');

export const eFoto = record => record.azione === coda.AZIONE_FOTO;
export const eTodo = record => record.azione === coda.AZIONE_TODO;
// Foto e to do seguono un passo e non cambiano lo stato della segnalazione.
export const eAccessorio = record => eFoto(record) || eTodo(record);

// Le foto di un passo rifiutato (decisione di Francesco del 20/11/2026, «Sì, i
// consigli»). Si scartano SOLO quando la segnalazione non esiste, cioè quando
// il passo rifiutato è un'apertura (oggi «nome non ammesso»). Per ogni altro
// passo rifiutato la segnalazione esiste — il server rifiuta passaggio,
// chiusura e riapertura solo dopo averla trovata, e «sconosciuta» non è un
// rifiuto definitivo — e le foto si mandano lo stesso: documentano il lavoro
// fatto, e il server le accetta anche su una chiusa. Vale per tutti i rifiuti
// di quei passi, non solo per «già chiusa»: «già aperta» su una riapertura e
// «nome non ammesso» su una riapertura rifiutano il cambio di stato, non la
// segnalazione. Il rifiuto del passo resta fra i «Non registrati».
export const fotoScartateConIlPasso = passo => passo.azione === 'apertura';

const motore = creaMotore({
  coda,
  conservaUltime: () => impostazioniSegnalazioni().conservaUltime,
  inviaRecord: record => inviaSingola(record),
  // I passi di una segnalazione partono nell'ordine in cui sono stati fatti,
  // anche quando uno aspetta i 5 secondi di «Annulla» (dalla 0.62.0).
  filaDi: record => record.idSegnalazione,
  async segnaInviato(record, risposta) {
    record.idRiga = risposta.id || null;
    record.esitoServer = risposta.rifiutato || (risposta.giaPresente ? 'gia_presente' : 'ok');
    // Un rifiuto definitivo non è un invio arrivato: non si conta.
    if (risposta.rifiutato) record.nonContare = true;
    // Una foto non è un passo: si conta a parte, e il motore non la conta fra i passi.
    if (eFoto(record)) {
      if (!risposta.rifiutato) coda.incrementaFotoInviate(1);
      record.nonContare = true;
    }
    // Un to do non è un passo e non cambia l'elenco: niente conto, niente lettura.
    if (eTodo(record)) {
      record.nonContare = true;
      record.idTask = risposta.idTask || '';
      return;
    }
    // Il passo è sul server: l'elenco va riletto, altrimenti la home continua a
    // mostrare la segnalazione come se toccasse ancora a chi l'ha appena passata.
    // Finita la lettura si avvisa la vista, che si ridisegna con l'elenco nuovo:
    // il ridisegno che segue l'invio arriva prima che la lettura finisca.
    // Una foto non cambia chi deve intervenire: dodici foto non sono dodici
    // letture dell'elenco. Il numero delle foto lo riporta la lettura dopo.
    if (!eFoto(record)) leggiElenco().then(() => motore.notifica()).catch(() => {});
  },
});

export const { alCambiamento, avvia, riprova, notifica, fermoPerMemoria } = motore;

// Le foto viaggiano con un nome che il server usa per l'allegato: le prime otto
// lettere dell'idClient e il numero della foto. Diverse fra loro nello stesso
// invio, e fisse fra un tentativo e l'altro: il server riconosce quelle già
// caricate da un invio ripreso e non le carica due volte.
//
// Dalla 0.44.0 una foto singola si chiama col suo `idClient` intero: unico, fisso
// fra i tentativi, e l'archiviatore la ricollega alla sua riga negli interventi
// leggendo il nome. Le foto dentro un passo di una 0.43.x restano `idClient8-n`.
export function nomeFoto(record, indice) {
  if (eFoto(record)) return String(record.id);
  return `${String(record.id).slice(0, 8)}-${indice + 1}`;
}

export async function corpoInvio(record, impostazioni, dispositivo, versione) {
  const foto = [];
  for (let i = 0; i < (record.foto || []).length; i += 1) {
    foto.push({ nome: nomeFoto(record, i), contenutoBase64: await blobInBase64(record.foto[i]) });
  }
  if (eTodo(record)) {
    return {
      token: impostazioni.token,
      azione: record.azione,
      idClient: record.id,
      idSegnalazione: record.idSegnalazione,
      idPasso: record.idPasso,
      operatore: record.autore,
      assegnatario: record.assegnatario,
      perConto: record.perConto || '',
      scadenza: record.scadenza || '',
      idDispositivo: dispositivo,
      versioneApp: versione,
    };
  }
  if (eFoto(record)) {
    return {
      token: impostazioni.token,
      azione: record.azione,
      idClient: record.id,
      idSegnalazione: record.idSegnalazione,
      idPasso: record.idPasso,
      operatore: record.autore,
      dataIntervento: record.dataIntervento,
      idDispositivo: dispositivo,
      versioneApp: versione,
      foto,
    };
  }
  return {
    token: impostazioni.token,
    azione: record.azione,
    idClient: record.id,
    idSegnalazione: record.idSegnalazione,
    operatore: record.autore,
    passaA: record.passaA || '',
    // Dalla 0.46.0, in ogni passo; pieno solo nell'apertura. Un passo rimasto in
    // coda da una 0.45.0 non ce l'ha e parte con ''. Le funzioni di prima lo
    // ignorano.
    titolo: record.titolo || '',
    // Dalla 0.63.0: la data prevista, solo se c'è (le funzioni di prima la ignorano).
    ...(record.dataPrevista ? { dataPrevista: record.dataPrevista } : {}),
    testo: record.testo || '',
    commessa: record.commessa || '',
    ambito: record.ambito || '',
    piano: record.piano || '',
    unita: record.unita || '',
    parteComune: record.parteComune || '',
    dataIntervento: record.dataIntervento,
    idDispositivo: dispositivo,
    versioneApp: versione,
    foto,
  };
}

// Dalla 0.55.0 `todo_non_previsto` ha due casi con due frasi: il cantiere senza
// piano e il passo che tocca alla Riunione (motivo `riunione`). Il secondo
// diventa `todo_riunione`, il caso del telefono con la sua frase.
export function esitoDa(dati) {
  if (dati && dati.esito === 'todo_non_previsto' && dati.motivo === 'riunione') return 'todo_riunione';
  return (dati && dati.esito) || '';
}

async function leggiEsito(risposta) {
  try {
    return esitoDa(await risposta.clone().json());
  } catch {
    return '';
  }
}

// Una foto parte DOPO il suo passo. Il motore manda gli elementi in ordine, ma
// un passo in errore resta indietro e il giro va avanti: senza questo controllo
// la foto arriverebbe prima del passo, e se il passo venisse poi rifiutato
// («già chiusa») la foto resterebbe attaccata a una segnalazione a cui non
// appartiene. Un passo che non c'è più nella coda è arrivato ed è stato potato.
export const MESSAGGIO_ATTESA_PASSO = 'Aspetta il suo passaggio, che non è ancora arrivato: parte subito dopo.';

// Dalla 0.48.0 vale anche per il to do, che si scarta con OGNI passo rifiutato:
// un passaggio rifiutato non entra nella storia, e il to do non avrebbe numero.
export function attesaDelPasso(record, elementi) {
  if (!eAccessorio(record)) return '';
  const passo = elementi.find(r => r.id === record.idPasso);
  if (!passo) return '';
  if (passo.stato === 'inviata') {
    if (!RIFIUTI_DEFINITIVI[passo.esitoServer]) return '';
    return eTodo(record) || fotoScartateConIlPasso(passo) ? 'rifiutato' : '';
  }
  return 'in_attesa';
}

// Le frasi di C19 (Francesco, 09/12/2026, «Frase per caso, codice nascosto»).
// Lette da una fonte sola (revisore 0.62.0, punto 6): core/tecnico.js e la
// riga in errore di «Oggi» (core/riga-errore.js).
export const FRASE_SERVIZIO_NON_RISPONDE = FRASI_RIGA.servizioNonRisponde();
export const FRASE_NON_ACCETTATA = FRASI_RIGA.nonAccettata();

// Una risposta non 2xx dell'invio. C19 (Francesco, 09/12/2026): una frase per
// caso a video, il codice nel title e in console (core/tecnico.js): servizio
// che non risponde (5xx) e richiesta non accettata (il resto). Per il to do,
// cosa non è riuscito (la riga o il collegamento) va nel tecnico, non a video
// (revisore 0.62.0, bloccante 2).
export function fraseRispostaNonOk(status, esito) {
  const quale = { errore_scrittura_task: ': la riga del to do non si è scritta', errore_scrittura_taskrif: ': il to do non si è collegato alla segnalazione', errore_lettura_task: ': la lista dei to do non si è letta' }[esito] || '';
  const tecnico = `HTTP ${status}${esito ? `, ${esito}` : ''}${quale}${spiegazioneStato(status)}`;
  return nascondiTecnico(status >= 500 ? FRASE_SERVIZIO_NON_RISPONDE : FRASE_NON_ACCETTATA, tecnico);
}

async function inviaSingola(record) {
  const impostazioni = impostazioniSegnalazioni();
  if (!impostazioni.endpoint) {
    throw new Error('Indirizzo non configurato: apri le impostazioni del modulo Segnalazioni');
  }
  const attesa = attesaDelPasso(record, await coda.elenca());
  if (attesa === 'rifiutato') return { rifiutato: eTodo(record) ? 'todo_passo_rifiutato' : 'passo_non_registrato' };
  if (attesa === 'in_attesa') throw new Error(MESSAGGIO_ATTESA_PASSO);
  // Dalla 0.57.0 la firma del dispositivo registrato, fatta a ogni tentativo
  // (vale 2 minuti e il nonce è uno per richiesta).
  const corpo = await conFirma(await corpoInvio(record, impostazioni, await idDispositivo(), await versioneApp()), 'segnalazioni');
  let risposta;
  try {
    risposta = await fetchConScadenza(normalizzaEndpoint(impostazioni.endpoint), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
  } catch (errore) {
    if (errore && errore.name === 'AbortError') throw new Error(messaggioScaduto());
    // C19 (revisore 0.62.0, bloccante 2): il motivo tecnico fuori dal video.
    throw new Error(navigator.onLine
      ? nascondiTecnico(FRASI_RIGA.nessunaRisposta(), 'nessuna risposta dall’indirizzo: rete assente o CORS')
      : 'Rete non disponibile');
  }
  const esito = await leggiEsito(risposta);
  if (RIFIUTI_DEFINITIVI[esito]) return { rifiutato: esito };
  const identita = rifiutoIdentita(esito, Boolean(corpo.firmaDispositivo));
  if (identita) throw new Error(identita);
  if (risposta.status === 409 && esito === 'segnalazione_sconosciuta') {
    // Dalla 0.49.1: si aspetta solo se l'apertura è ancora in coda su questo
    // telefono. Altrimenti la segnalazione in ufficio non c'è più (tolta, come le
    // prove del 03/12/2026) e il passo cercherebbe per sempre: va fra i «Non
    // registrati».
    if (aperturaInCoda(record.idSegnalazione, await coda.elenca())) {
      throw new Error('La segnalazione non è ancora arrivata in ufficio: si riprova da sola.');
    }
    return { rifiutato: 'segnalazione_tolta' };
  }
  if (risposta.status === 409 && esito === 'passo_non_arrivato') {
    throw new Error('Il passaggio del to do non è ancora nella storia della segnalazione: si riprova da solo.');
  }
  if (!risposta.ok) throw new Error(fraseRispostaNonOk(risposta.status, esito));
  let id = null;
  let idTask = '';
  try {
    const corpoRisposta = await risposta.clone().json();
    id = Number(corpoRisposta.id) || null;
    idTask = String(corpoRisposta.idTask || '');
  } catch {
    id = null;
  }
  // Le funzioni di prima della 0.48.0 non conoscono `todo`: rispondono
  // `payload_incompleto` sul primo campo di un passo che manca (400, già
  // trattato sopra come errore che si ritenta). Non si finge un to do creato.
  return { id, idTask, giaPresente: await eGiaPresente(risposta) };
}

// --- Lettura -------------------------------------------------------------------
// Una lettura sola per volta: la home e la tessera la chiedono tutte e due
// all'apertura, e due richieste uguali in parallelo non servono a niente.
let letturaInCorso = null;

export function leggiElenco() {
  if (letturaInCorso) return letturaInCorso;
  letturaInCorso = (async () => {
    const impostazioni = impostazioniSegnalazioni();
    if (!impostazioni.endpointElenco) throw new Error('Indirizzo dell’elenco non configurato');
    if (!navigator.onLine) throw new Error('Rete non disponibile');
    const risposta = await fetchConScadenza(normalizzaEndpoint(impostazioni.endpointElenco), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(await conFirma({ token: impostazioni.token, operatore: impostazioniApp.autore }, 'segnalazioni-elenco')),
    }, 60000);
    if (!risposta.ok) {
      const identita = rifiutoLettura(await leggiEsito(risposta));
      if (identita) throw new Error(identita);
    }
    // C19 (Francesco, 09/12/2026): «Elenco non aggiornato. Riprova tra poco.»,
    // il codice nel title e in console (core/tecnico.js).
    if (!risposta.ok) {
      const e = new Error(nascondiTecnico(FRASE_ELENCO_NON_AGGIORNATO, `HTTP ${risposta.status}${spiegazioneStato(risposta.status)}`));
      e.caso = 'elenco_non_aggiornato';
      throw e;
    }
    const dati = await risposta.json();
    if (!dati || !Array.isArray(dati.segnalazioni)) throw new Error('Risposta dell’elenco non leggibile');
    // «Cambiata» (0.66.7): il confronto con l'elenco salvato, prima di sostituirlo.
    const prima = elencoSalvato();
    if (prima.lettoIl) segnaCambiate(prima.segnalazioni, dati.segnalazioni, impostazioniApp.autore);
    salvaElenco(dati.segnalazioni);
    // Il menù «Deve passare a» dei registrati, dietro all'elenco (dalla 0.62.0).
    if (personaDelDispositivo()) leggiDestinatari().catch(() => {});
    return elencoSalvato();
  })().finally(() => { letturaInCorso = null; });
  return letturaInCorso;
}

// --- A chi si può passare (dalla 0.62.0) -------------------------------------------
// Decisione di Francesco dell'08/12/2026: sui dispositivi registrati il menù
// «Deve passare a» sono le persone attive con le Segnalazioni accese, più
// «Riunione», lette dal server; l'elenco fisso (core/operatori.js) resta per i
// dispositivi non registrati. L'ultimo elenco letto resta sul dispositivo, così
// il menù c'è anche senza rete.
const CHIAVE_DESTINATARI = 'llitalia.segnalazioni.destinatari';
// Dalla 0.63.0 (§8): i supervisori (dalla 0.66.5 in cima all'elenco di «Passa»; fino alla 0.66.4 il menù di «Lavoro finito»). Letti con i
// destinatari, salvati accanto.
const CHIAVE_SUPERVISORI = 'llitalia.segnalazioni.supervisori';
export function supervisoriSalvati() {
  try {
    const v = JSON.parse(localStorage.getItem(CHIAVE_SUPERVISORI));
    return Array.isArray(v) && v.every(n => typeof n === 'string') ? v : null;
  } catch {
    return null;
  }
}
export function destinatariSalvati() {
  try {
    const v = JSON.parse(localStorage.getItem(CHIAVE_DESTINATARI));
    return Array.isArray(v) && v.every(n => typeof n === 'string') ? v : null;
  } catch {
    return null;
  }
}
export async function leggiDestinatari() {
  const impostazioni = impostazioniSegnalazioni();
  if (!impostazioni.endpointElenco || !navigator.onLine) return destinatariSalvati();
  try {
    const risposta = await fetchConScadenza(normalizzaEndpoint(impostazioni.endpointElenco), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(await conFirma({ token: impostazioni.token, operatore: impostazioniApp.autore, destinatari: true }, 'segnalazioni-elenco')),
    }, 30000);
    if (!risposta.ok) return destinatariSalvati();
    const dati = await risposta.json();
    if (dati && Array.isArray(dati.nomi)) {
      try { localStorage.setItem(CHIAVE_DESTINATARI, JSON.stringify(dati.nomi)); } catch { /* resta l'ultimo */ }
      if (Array.isArray(dati.supervisori)) {
        try { localStorage.setItem(CHIAVE_SUPERVISORI, JSON.stringify(dati.supervisori)); } catch { /* resta l'ultimo */ }
      }
    }
  } catch { /* senza risposta resta l'ultimo elenco letto */ }
  return destinatariSalvati();
}

export async function leggiStoria(idSegnalazione) {
  const impostazioni = impostazioniSegnalazioni();
  if (!impostazioni.endpointElenco || !navigator.onLine) return storiaSalvata(idSegnalazione);
  try {
    const risposta = await fetchConScadenza(normalizzaEndpoint(impostazioni.endpointElenco), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(await conFirma({ token: impostazioni.token, operatore: impostazioniApp.autore, idSegnalazione }, 'segnalazioni-elenco')),
    }, 60000);
    if (!risposta.ok) {
      rifiutoLettura(await leggiEsito(risposta));
      return storiaSalvata(idSegnalazione);
    }
    const dati = await risposta.json();
    if (!dati || !Array.isArray(dati.interventi)) return storiaSalvata(idSegnalazione);
    // Dalla 0.48.0 anche i to do (null se le funzioni non li hanno letti, o
    // sono di prima: allora la scheda non ne parla).
    salvaStoria(idSegnalazione, dati.interventi, Date.now(), Array.isArray(dati.todo) ? dati.todo : null);
    return storiaSalvata(idSegnalazione);
  } catch {
    return storiaSalvata(idSegnalazione);
  }
}

function blobInBase64(blob) {
  return new Promise((risolvi, rifiuta) => {
    const lettore = new FileReader();
    lettore.onload = () => risolvi(String(lettore.result).split(',')[1] || '');
    lettore.onerror = () => rifiuta(new Error('Lettura della foto non riuscita'));
    lettore.readAsDataURL(blob);
  });
}
