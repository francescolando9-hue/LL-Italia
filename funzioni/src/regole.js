// Le regole del modulo Segnalazioni, lato server (dalla 0.43.0).
//
// Decisione di Francesco del 20/11/2026: niente flow di Power Automate, due
// funzioni su Azure Functions che scrivono su SharePoint con un'identità che
// vede il solo sito Cantieri LL. Questo file è il cuore delle due funzioni ed
// è PURO: non sa niente di Azure né di SharePoint. Parla con un «archivio»
// (src/sharepoint.js in esercizio, src/memoria.js nei collaudi), e restituisce
// `{ stato, corpo }`. Così le stesse regole girano nei collaudi del server e in
// quelli dell'app (collaudi/29-segnalazioni.js): app e server si provano
// insieme, e un contratto che diverge diventa rosso.
//
// Il contratto è quello che l'app manda dalla 0.43.0 (modules/segnalazioni/
// invio.js). Le colonne si chiamano come nelle liste SharePoint.

import { timingSafeEqual } from 'node:crypto';
import { miniatura, tipoDaiByte, ErroreMiniatura, MASSIMO_BYTE_ORIGINALE } from './miniature.js';
import { AZIONE_TODO, AZIONE_SCADENZA, riceviTodo, cambiaScadenza, todoDellaSegnalazione } from './todo.js';
import { destinatarioDi } from './notifiche.js';

// Chi apre: dalla 0.63.0 (decisione del Responsabile App del 09/12/2026, con
// la regola della consegna §12) nessun elenco di nomi, nemmeno come ripiego per
// chi non è registrato: apre chi ha il ruolo «apre» nel gestionale (src/identita.js).
// Chi non è registrato non apre e non cambia la data dei to do. Fino alla 0.62.0
// c'era l'elenco POSSONO_APRIRE (decisioni di Francesco del 20/11, 06/12 e 07/12/2026).
// Chi riapre e chi chiude: dalla 0.63.0 (consegna §12, Responsabile App,
// 09/12/2026) nessun elenco di nomi, nemmeno come ripiego per chi non è
// registrato: lo dice il gestionale (livello Supervisiona delle Segnalazioni).
// Chi non è registrato in `Persone` non supervisiona niente. Se nessuno
// supervisiona, il ripiego è il ruolo amministra (src/identita.js,
// `supervisoriSegnalazioni`).
// Dalla 0.44.0 le foto non hanno limite (Francesco, 20/11/2026: «le foto non
// devono essere massimo 3, numero libero») e viaggiano una per richiesta, con
// l'azione `foto`. I passi dei telefoni ancora alla 0.43.x portano le foto
// dentro di sé, fino a 3: il massimo che quell'app manda. Oltre è un invio che
// nessuna app scrive, e si rifiuta. Il limite per segnalazione non c'è più.
export const FOTO_PER_PASSO = 3;
export const AZIONI = ['apertura', 'passaggio', 'chiusura', 'riapertura'];
// L'azione delle foto singole: non è un passo e non cambia la segnalazione.
export const AZIONE_FOTO = 'foto';
// Le chiuse restano nell'elenco per 30 giorni: servono a chi deve riaprirle.
export const GIORNI_CHIUSE = 30;
// Il titolo di una segnalazione (dalla 0.46.0, decisione 5 di Francesco del
// 02/12/2026): obbligatorio nell'app, fino a 40 caratteri. Il server non lo
// pretende, perché i telefoni ancora alla 0.45.0 non lo mandano; lo taglia a
// 40 e lo scrive nella colonna `Titolo` solo se la colonna c'è.
export const TITOLO_MASSIMO = 40;
export const COLONNA_TITOLO = 'Titolo';
// La data prevista dell'intervento (dalla 0.63.0, consegna §8; Francesco,
// 09/12/2026: «Sì, aggiungila»): facoltativa, AAAA-MM-GG, detta da chi passa la
// segnalazione («il 14/12 è lì»). Sta nella colonna `DataPrevista` della lista
// Segnalazioni, che crea Francesco: finché manca non si scrive e lo si annota,
// come per `Titolo`. Le segnalazioni di prima restano senza data. Ogni passaggio,
// riapertura e chiusura la riscrive: quella che vale è dell'ultimo passaggio.
export const COLONNA_DATA_PREVISTA = 'DataPrevista';
// La lista può restituire la data come mezzanotte italiana in UTC
// («2026-12-13T23:00:00Z») o com'è stata scritta: il giorno si legge
// sempre all'ora italiana.
export function giornoDaLista(v) {
  const d = new Date(String(v || ''));
  if (!v || Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
const DATA_PREVISTA = /^(\d{4})-(\d{2})-(\d{2})$/;
export function dataPrevistaValida(v) {
  const m = DATA_PREVISTA.exec(String(v || ''));
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}
// Lo storico degli invii riletto dal server (dalla 0.46.0, decisione 1): bolle
// o foto confermate di un dispositivo negli ultimi 60 giorni. In sola lettura.
export const GIORNI_STORICO = 60;
export const STORICI = ['bolle', 'foto'];

// Identificativi dell'app: lettere, cifre e trattini. Stringerli qui serve a
// due cose: finiscono in un filtro OData (src/sharepoint.js) e nelle risposte,
// e niente di quello che arriva da fuori deve poterne cambiare il senso.
export const ID_VALIDO = /^[A-Za-z0-9-]{8,64}$/;
const NOME_FOTO_VALIDO = /^[A-Za-z0-9-]{1,64}$/;
// Un allegato messo dall'app: `idClient.jpg` (0.44.0) o `idClient8-n.jpg` (0.43.x),
// cioè otto lettere o cifre, un trattino e il resto. Uno aggiunto a mano dalla
// lista (`IMG_1234.jpg`, un PDF) non è una foto dell'app e non entra in NumeroFoto:
// altrimenti l'archiviatore avrebbe sempre una foto in meno di quelle contate.
export const ALLEGATO_DELL_APP = /^[A-Za-z0-9]{8}-[A-Za-z0-9-]{1,55}\.jpg$/;

const risposta = (stato, corpo) => ({ stato, corpo });

// L'archivio è fermo (la sera del passaggio al database, o il ritorno indietro:
// src/archivio-segnalazioni.js). La risposta deve far aspettare OGNI app già
// installata: un 503 con un esito che nessuna conosce resta «errore» nella coda
// (modules/segnalazioni/invio.js) e si ritenta da sola. Un 409 o uno degli esiti
// definitivi butterebbe il passo fra i «Non registrati»; un 200 lo darebbe per
// arrivato. Collaudo: collaudi/150-segnalazioni-fermo.js.
export const ESITO_FERMO = 'archivio_fermo';

// Se la lista delle segnalazioni ha una colonna. Un archivio che non sa
// rispondere (uno di prima della 0.46.0) vale «no»; una lettura che fallisce
// vale «no» e si annota: meglio una segnalazione senza titolo che una
// segnalazione rifiutata per una colonna.
async function colonnaPresente(archivio, nome, registra) {
  if (typeof archivio.colonnaPresente !== 'function') return false;
  try {
    return Boolean(await archivio.colonnaPresente(nome));
  } catch (e) {
    registra('colonne', e);
    return false;
  }
}

export function tokenValido(atteso, ricevuto) {
  if (typeof atteso !== 'string' || atteso.length < 16 || typeof ricevuto !== 'string') return false;
  const a = Buffer.from(atteso, 'utf8');
  const b = Buffer.from(ricevuto, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

// `dataIntervento` arriva ISO con fuso (`2026-11-20T15:11:17+01:00`); in
// lista va come 14 cifre AAAAMMGGHHMMSS dell'ora del telefono. Il fuso si
// lascia cadere di proposito, come nella raccolta delle foto: è l'ora che
// l'operatore ha visto sul telefono.
export function cifre14(iso) {
  return String(iso || '').slice(0, 19).replace(/\D/g, '');
}

function testo(v, massimo = 4000) {
  return typeof v === 'string' ? v.slice(0, massimo) : '';
}

// Perché la richiesta non si può nemmeno guardare. Vuoto se va bene.
export function payloadIncompleto(d) {
  if (!d || typeof d !== 'object') return 'corpo';
  if (!ID_VALIDO.test(String(d.idClient || ''))) return 'idClient';
  if (!ID_VALIDO.test(String(d.idSegnalazione || ''))) return 'idSegnalazione';
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(String(d.dataIntervento || ''))) return 'dataIntervento';
  if (!testo(d.operatore)) return 'operatore';
  if (!AZIONI.includes(d.azione) && d.azione !== AZIONE_FOTO) return 'azione';
  if (d.azione === 'apertura' && !testo(d.commessa)) return 'commessa';
  if (d.azione === 'passaggio' && !testo(d.passaA)) return 'passaA';
  if (d.dataPrevista !== undefined && d.dataPrevista !== '' && d.dataPrevista !== null && !dataPrevistaValida(d.dataPrevista)) return 'dataPrevista';
  if (d.azione === AZIONE_FOTO && !ID_VALIDO.test(String(d.idPasso || ''))) return 'idPasso';
  const foto = d.foto === undefined ? [] : d.foto;
  if (!Array.isArray(foto)) return 'foto';
  // Una foto per richiesta, esattamente: due in una richiesta sono un'app
  // che non segue il contratto, e nessuna è una richiesta vuota.
  if (d.azione === AZIONE_FOTO && foto.length !== 1) return 'foto';
  if (foto.length > FOTO_PER_PASSO) return 'foto';
  for (const f of foto) {
    if (!f || !NOME_FOTO_VALIDO.test(String(f.nome || '')) || !testo(f.contenutoBase64, Infinity)) return 'foto';
  }
  if (new Set(foto.map(f => f.nome)).size !== foto.length) return 'foto';
  return '';
}

// --- Ricevitore: apertura, passaggio, chiusura, riapertura ------------------

// --- La persona dalla firma (dalla 0.57.0, specifica identità §4) -------------
// Con `identita` (src/identita.js) un invio può portare la firma del
// dispositivo (`firmaDispositivo`): allora l'operatore NON è quello scritto nel
// corpo ma la persona assegnata al dispositivo, e i permessi sono i suoi ruoli e
// i suoi moduli. Senza firma, finché l'interruttore «Solo dispositivi
// registrati» è spento, tutto come prima: operatore dal corpo, elenchi di qui.
// Restituisce `{ d, ruoli }` (ruoli null = elenchi di prima) o `{ rifiuto }`.
async function chiFirma(d, identita, azione, { registra, modulo = '' } = {}) {
  if (!identita) return { d, ruoli: null };
  const p = await identita.perInvio(d, azione, { log: { registra } });
  if (p.rifiuto) return p;
  if (p.libero) {
    await identita.segnaSenzaRegistrazione(d.operatore, d.idDispositivo, azione, { registra });
    return { d, ruoli: null };
  }
  const c = p.contesto;
  // `modulo` può essere una funzione del corpo (le letture, dalla 0.66.0): ''
  // vuol dire nessun modulo da controllare.
  const serve = typeof modulo === 'function' ? modulo(d) : modulo;
  if (serve && !c.moduli.includes(serve)) return { rifiuto: risposta(403, { esito: 'modulo_spento', modulo: serve }) };
  const { firmaDispositivo, ...resto } = d;
  void firmaDispositivo;
  return {
    d: { ...resto, operatore: c.firma }, ruoli: c.ruoli, supervisiona: Array.isArray(c.supervisiona) ? c.supervisiona : [], contesto: c,
  };
}

// --- Il modulo di ogni lettura (dalla 0.66.0) ------------------------------------
// Correzione degli accessi decisa da Francesco il 12/12/2026: fino alla 0.65.x
// le letture firmate non controllavano il modulo, e ogni dispositivo registrato
// leggeva segnalazioni, storia, foto e nomi. La stessa funzione serve più
// moduli, quindi il modulo si ricava da cosa si chiede:
//   storico 'bolle'         → Bolle   (e solo il proprio idDispositivo)
//   storico 'foto'          → Foto    (e solo il proprio idDispositivo)
//   foto 'cantiere'         → Foto    («Ultime foto del cantiere», in Foto cantiere)
//   foto 'segnalazione'     → Segnalazioni
//   destinatari             → Segnalazioni
//   notifiche 'iscrivi'     → Segnalazioni (le notifiche sono delle segnalazioni)
//   notifiche 'chiave'/'togli' → nessuno: la chiave pubblica non è un dato, e
//                             togliere la propria iscrizione deve riuscire
//                             anche a chi le Segnalazioni le ha perse
//   elenco e storia         → Segnalazioni
// Un valore che la lettura non conosce non chiede un modulo: risponde la
// lettura col suo 400, come prima. Senza firma (interruttore spento) non si
// controlla niente, come prima della 0.57.0.
export function moduloDellaLettura(d) {
  if (d.destinatari !== undefined) return 'segnalazioni';
  if (d.storico !== undefined) return STORICI.includes(d.storico) ? d.storico : '';
  if (d.foto !== undefined) return d.foto === 'cantiere' ? 'foto' : d.foto === 'segnalazione' ? 'segnalazioni' : '';
  if (d.notifiche !== undefined) return d.notifiche === 'iscrivi' ? 'segnalazioni' : '';
  return 'segnalazioni';
}

export async function riceviPasso(dati, archivio, { token, registra = () => {}, notifiche = null, identita = null }) {
  if (!dati || !tokenValido(token, dati.token)) return risposta(401, { esito: 'token_non_valido' });
  // Prima di tutto il resto: da fermi non si consuma la firma e non si scrive
  // niente, nemmeno per le foto, i to do e le scadenze.
  if (archivio.fermo) return risposta(503, { esito: ESITO_FERMO });
  const chi = await chiFirma(dati, identita, 'segnalazioni', { registra, modulo: 'segnalazioni' });
  if (chi.rifiuto) return chi.rifiuto;
  const { d, ruoli, supervisiona } = chi;
  // Senza firma (ruoli null) non apre nessuno (0.63.0, come il §12).
  const apre = ruoli ? ruoli.includes('apre') : false;
  // Dalla 0.63.0 anche la scorta di chi amministra supervisiona (src/identita.js).
  // Senza firma (ruoli null) non coordina nessuno (consegna §12).
  let coordina = ruoli ? ruoli.includes('coordina') || (supervisiona || []).includes('segnalazioni') : false;
  // Fino alla 0.66.6, se nessuno supervisionava le Segnalazioni, chiudeva e
  // riapriva chi amministra. Dalla 0.66.7 (Francesco, 15/12/2026: «amministra»
  // apre solo persone e dispositivi) il ripiego non c'è più: chiude e riapre
  // solo chi supervisiona le Segnalazioni.
  // Dalla 0.48.0 (specifica §2): il to do, elemento suo della coda, e la
  // scadenza cambiata dalla scheda. Non sono passi: regole in src/todo.js.
  if (d.azione === AZIONE_TODO) return riceviTodo(d, archivio, registra);
  if (d.azione === AZIONE_SCADENZA) return cambiaScadenza(d, archivio, { possono: apre ? [d.operatore] : [], registra });
  const manca = payloadIncompleto(d);
  if (manca) return risposta(400, { esito: 'payload_incompleto', campo: manca });
  if (d.azione === AZIONE_FOTO) return riceviFoto(d, archivio, registra);
  if (d.azione === 'apertura' && !apre) return risposta(403, { esito: 'operatore_non_ammesso' });
  if (d.azione === 'riapertura' && !coordina) return risposta(403, { esito: 'operatore_non_ammesso' });
  const foto = Array.isArray(d.foto) ? d.foto : [];
  let gia;
  let seg;
  try {
    gia = await archivio.cercaIntervento(d.idClient);
    if (gia) return risposta(200, { esito: 'gia_presente', idClient: d.idClient });
    seg = await archivio.cercaSegnalazione(d.idSegnalazione);
  } catch (e) {
    registra('lettura', e);
    return risposta(500, { esito: 'errore_lettura' });
  }

  // Un invio ripreso dopo un guasto a metà: la segnalazione è già stata
  // aggiornata da QUESTO invio (lo dice IdClient), ma l'intervento non è stato
  // scritto, quindi la guardia sui doppioni lo lascia passare. Non ha
  // conflitti e non conta le foto due volte.
  const ripresa = Boolean(seg) && seg.IdClient === d.idClient;
  // Dalla 0.62.0 (decisione di Francesco dell'08/12/2026): da un dispositivo
  // registrato si passa solo a una persona attiva con le Segnalazioni accese, o a
  // «Riunione». Senza firma resta l'elenco fisso dell'app, come prima. Si
  // controlla DOPO la ricerca del doppione (revisore 0.62.0): un passo già
  // scritto, ripetuto dopo che il destinatario è stato spento, è `gia_presente`.
  if (!ripresa && ruoli && identita && testo(d.passaA) && ['apertura', 'passaggio', 'riapertura'].includes(d.azione)) {
    let ammessi;
    try {
      ammessi = await identita.destinatariSegnalazioni();
    } catch (e) {
      registra('destinatari', e);
      return risposta(500, { esito: 'errore_lettura' });
    }
    if (!ammessi.includes(String(d.passaA).trim())) return risposta(403, { esito: 'destinatario_non_ammesso' });
  }
  if (!ripresa) {
    if (!seg && d.azione !== 'apertura') return risposta(409, { esito: 'segnalazione_sconosciuta' });
    if (seg && d.azione !== 'apertura') {
      if ((d.azione === 'passaggio' || d.azione === 'chiusura') && seg.Stato === 'Chiusa') return risposta(409, { esito: 'gia_chiusa' });
      if (d.azione === 'riapertura' && seg.Stato === 'Aperta') return risposta(409, { esito: 'gia_aperta' });
      // Dalla 0.63.0 (consegna §8, Francesco 09/12/2026: «dovrebbe essere
      // risolvibile, chiudi, solo da me e Paolo»): chiude solo chi supervisiona
      // le Segnalazioni, cioè ha il ruolo ricavato `coordina` (src/livelli.js).
      // Niente nomi: lo dice il gestionale. Senza firma (interruttore spento)
      // non chiude nessuno (consegna §12). Le segnalazioni già chiuse restano
      // chiuse: cambia solo chi chiude da ora.
      if (d.azione === 'chiusura' && !coordina) {
        return risposta(403, { esito: 'chiusura_non_ammessa' });
      }
      // Dalla 0.44.0 non c'è più «troppe foto»: il limite per segnalazione è tolto.
    }
  }
  // Un archivio che sa scrivere il passo intero (il database) lo fa da sé, insieme
  // o per niente, e ricontrolla lo stato. La lista va avanti come sempre, qui sotto.
  if (typeof archivio.registraPasso === 'function') {
    let r;
    try {
      r = await archivio.registraPasso({
        idClient: d.idClient,
        idSegnalazione: d.idSegnalazione,
        azione: d.azione,
        operatore: testo(d.operatore, 255),
        passaA: testo(d.passaA, 255),
        testo: testo(d.testo),
        dataIntervento: d.dataIntervento,
        dataPrevista: d.dataPrevista || '',
        idDispositivo: testo(d.idDispositivo, 255),
        versioneApp: testo(d.versioneApp, 255),
        title: titoloRiga(d),
        titolo: testo(d.titolo, TITOLO_MASSIMO).trim(),
        commessa: testo(d.commessa, 255),
        ambito: testo(d.ambito, 255),
        piano: testo(d.piano, 255),
        unita: testo(d.unita, 255),
        parteComune: testo(d.parteComune, 255),
        foto: foto.map(f => ({ nome: `${f.nome}.jpg`, byte: Buffer.from(f.contenutoBase64, 'base64') })),
      });
    } catch (e) {
      registra('scrittura_segnalazione', e);
      return risposta(500, { esito: 'errore_scrittura_segnalazione' });
    }
    if (r.esito === 'gia_presente') return risposta(200, { esito: 'gia_presente', idClient: d.idClient });
    if (r.esito !== 'ok') return risposta(409, { esito: r.esito });
    await avvisaDestinatario(d, seg, { notifiche, registra });
    return risposta(200, { esito: 'ok', idSegnalazione: d.idSegnalazione, id: r.id, azione: d.azione });
  }
  const fotoTotali = !seg ? foto.length
    : (ripresa || d.azione === 'apertura') ? (Number(seg.NumeroFoto) || 0)
      : (Number(seg.NumeroFoto) || 0) + foto.length;

  const data = cifre14(d.dataIntervento);
  const comuni = {
    IdClient: d.idClient,
    UltimoIntervento: data,
    UltimoOperatore: testo(d.operatore, 255),
    UltimaNota: testo(d.testo),
    NumeroFoto: fotoTotali,
  };
  // La data prevista: solo se la colonna c'è (a mezzogiorno UTC, così il
  // giorno non cambia col fuso della lista). Senza data si svuota.
  let conData = {};
  if (['apertura', 'passaggio', 'riapertura', 'chiusura'].includes(d.azione) && (d.dataPrevista || seg)) {
    if (await colonnaPresente(archivio, COLONNA_DATA_PREVISTA, registra)) {
      conData = { [COLONNA_DATA_PREVISTA]: d.azione !== 'chiusura' && d.dataPrevista ? `${d.dataPrevista}T12:00:00Z` : null };
    } else if (d.dataPrevista) {
      registra('data_prevista', new Error(`colonna ${COLONNA_DATA_PREVISTA} assente dalla lista: data non scritta`));
    }
  }
  let id;
  try {
    if (!seg) {
      // Il titolo si scrive solo se la lista ha la colonna: le funzioni nuove
      // devono reggere anche prima che Francesco la crei. Senza colonna il
      // titolo non si scrive e lo si dice nel registro della funzione: la
      // segnalazione si apre lo stesso, e l'app mostra l'inizio del testo.
      const titolo = testo(d.titolo, TITOLO_MASSIMO).trim();
      let colonnaTitolo = false;
      if (titolo) {
        colonnaTitolo = await colonnaPresente(archivio, COLONNA_TITOLO, registra);
        if (!colonnaTitolo) registra('titolo', new Error(`colonna ${COLONNA_TITOLO} assente dalla lista: titolo non scritto`));
      }
      id = await archivio.creaSegnalazione({
        ...(colonnaTitolo ? { [COLONNA_TITOLO]: titolo } : {}),
        ...(conData[COLONNA_DATA_PREVISTA] ? conData : {}),
        Title: titoloRiga(d),
        IdSegnalazione: d.idSegnalazione,
        Commessa: testo(d.commessa, 255),
        Ambito: testo(d.ambito, 255),
        Piano: testo(d.piano, 255),
        Unita: testo(d.unita, 255),
        ParteComune: testo(d.parteComune, 255),
        Testo: testo(d.testo),
        ApertaDa: testo(d.operatore, 255),
        ApertaIl: data,
        Stato: 'Aperta',
        ToccaA: testo(d.passaA, 255) || testo(d.operatore, 255),
        StatoCodifica: 'Nuova',
        ...comuni,
      });
    } else {
      id = seg.ID;
      if (d.azione === 'passaggio') {
        await archivio.aggiornaSegnalazione(id, { ToccaA: testo(d.passaA, 255), ...comuni, ...conData });
      } else if (d.azione === 'chiusura') {
        await archivio.aggiornaSegnalazione(id, {
          Stato: 'Chiusa', ToccaA: null, ChiusaDa: testo(d.operatore, 255), ChiusaIl: data, ...comuni, ...conData,
        });
      } else if (d.azione === 'riapertura') {
        await archivio.aggiornaSegnalazione(id, {
          Stato: 'Aperta', ToccaA: testo(d.passaA, 255) || testo(d.operatore, 255), ChiusaDa: null, ChiusaIl: null, ...comuni, ...conData,
        });
      }
      // apertura ripresa: la segnalazione c'è già, si va avanti senza crearne un'altra.
    }
  } catch (e) {
    registra('scrittura_segnalazione', e);
    return risposta(500, { esito: 'errore_scrittura_segnalazione' });
  }

  // Foto come allegati della segnalazione, col nome fisso: un invio ripreso
  // trova quelle già caricate e non le carica una seconda volta.
  try {
    const presenti = new Set(await archivio.fotoPresenti(id));
    for (const f of foto) {
      const nome = `${f.nome}.jpg`;
      if (presenti.has(nome)) continue;
      await archivio.aggiungiFoto(id, nome, Buffer.from(f.contenutoBase64, 'base64'));
    }
  } catch (e) {
    registra('scrittura_foto', e);
    return risposta(500, { esito: 'errore_scrittura_foto' });
  }

  // L'intervento PER ULTIMO: è lui che fa da guardia sui doppioni. Se il giro
  // si ferma prima, l'app riprova e la guardia la lascia passare.
  try {
    await archivio.creaIntervento({
      Title: d.azione,
      IdSegnalazione: d.idSegnalazione,
      RigaSegnalazione: id,
      IdClient: d.idClient,
      Azione: d.azione,
      Operatore: testo(d.operatore, 255),
      PassaA: testo(d.passaA, 255),
      Testo: testo(d.testo),
      DataIntervento: data,
      NumeroFoto: foto.length,
      IdDispositivo: testo(d.idDispositivo, 255),
      VersioneApp: testo(d.versioneApp, 255),
    });
  } catch (e) {
    registra('scrittura_intervento', e);
    return risposta(500, { esito: 'errore_scrittura_intervento' });
  }
  await avvisaDestinatario(d, seg, { notifiche, registra });
  return risposta(200, { esito: 'ok', idSegnalazione: d.idSegnalazione, id, azione: d.azione });
}

// Il titolo della riga nella lista e nella tabella: cantiere e luogo.
const titoloRiga = d => `${testo(d.commessa, 100)} · ${testo(d.unita, 255) || testo(d.parteComune, 255)}`.slice(0, 255);

// La notifica a chi diventa «a chi tocca» (dalla 0.48.0, specifica §3): DOPO
// che il passo è registrato, e senza mai cambiarne la risposta. `avvisa` non
// lancia e ha il suo tetto di tempo; il try è una cintura in più.
async function avvisaDestinatario(d, seg, { notifiche, registra }) {
  const destinatario = destinatarioDi(d);
  if (!notifiche || !destinatario) return;
  const titolo = testo(d.titolo, TITOLO_MASSIMO).trim() || (seg && seg[COLONNA_TITOLO])
    || testo((seg && seg.Testo) || d.testo, TITOLO_MASSIMO);
  try {
    await notifiche.avvisa(destinatario, {
      titolo: `${testo(d.commessa, 20) || (seg && seg.Commessa) || ''} · ${titolo}`,
      testo: 'Tocca a te',
      url: `#/segnalazioni/scheda?id=${encodeURIComponent(d.idSegnalazione)}`,
      tag: d.idSegnalazione,
    });
  } catch (e) {
    registra('notifica', e);
  }
}

// --- Foto singole (dalla 0.44.0) --------------------------------------------
//
// Una richiesta, una foto. L'app la manda DOPO il passo a cui appartiene, con
// operatore e data di quel passo e il suo `idClient` in `idPasso`. La foto non è
// un passo: non cambia Stato, ToccaA, UltimaNota, UltimoOperatore né IdClient
// della segnalazione — IdClient è quello che riconosce un passo ripreso dopo un
// guasto a metà, e una foto che lo sovrascrivesse trasformerebbe la ripresa di
// una chiusura in un «già chiusa».
//
// Vale su una segnalazione chiusa (la foto di una chiusura arriva dopo la
// chiusura) e la manda chiunque abbia il codice, come passaggio e chiusura.
//
// Ordine dei passi, scelto per la ripresa:
//   1. allegato, saltato se c'è già col suo nome;
//   2. NumeroFoto, che si RICAVA dagli allegati: il più grande fra il valore
//      scritto e quanti allegati messi dall'app ha la segnalazione (quelli
//      aggiunti a mano dalla lista non contano: ALLEGATO_DELL_APP). Una ripresa che trova
//      l'allegato già caricato non conta due volte, e una caduta fra 1 e 2 si
//      recupera alla ripresa. Nel caso normale è il +1 della specifica;
//   3. la riga in SegnalazioniInterventi, PER ULTIMA: è la guardia sui doppioni.
// L'idPasso sta in Testo: niente colonna nuova negli interventi, quindi le
// funzioni non dipendono da uno script di colonne. Nella storia esce come
// `idPasso`, e il testo di una riga `foto` resta vuoto.
async function riceviFoto(d, archivio, registra) {
  const f = d.foto[0];
  const nome = `${f.nome}.jpg`;
  // Il database fa i tre passi insieme o per niente, con una procedura sola.
  if (typeof archivio.registraFoto === 'function') {
    let r;
    try {
      r = await archivio.registraFoto({
        idClient: d.idClient,
        idSegnalazione: d.idSegnalazione,
        idPasso: String(d.idPasso),
        operatore: testo(d.operatore, 255),
        dataIntervento: d.dataIntervento,
        idDispositivo: testo(d.idDispositivo, 255),
        versioneApp: testo(d.versioneApp, 255),
        nome,
        byte: Buffer.from(f.contenutoBase64, 'base64'),
      });
    } catch (e) {
      registra('scrittura_foto', e);
      return risposta(500, { esito: 'errore_scrittura_foto' });
    }
    if (r.esito === 'gia_presente') return risposta(200, { esito: 'gia_presente', idClient: d.idClient });
    if (r.esito !== 'ok') return risposta(409, { esito: r.esito });
    return risposta(200, { esito: 'ok', idSegnalazione: d.idSegnalazione, id: r.id, azione: AZIONE_FOTO, numeroFoto: r.numeroFoto });
  }
  let seg;
  try {
    if (await archivio.cercaIntervento(d.idClient)) return risposta(200, { esito: 'gia_presente', idClient: d.idClient });
    seg = await archivio.cercaSegnalazione(d.idSegnalazione);
  } catch (e) {
    registra('lettura', e);
    return risposta(500, { esito: 'errore_lettura' });
  }
  if (!seg) return risposta(409, { esito: 'segnalazione_sconosciuta' });
  const id = seg.ID;

  let allegati;
  try {
    const presenti = new Set(await archivio.fotoPresenti(id));
    if (!presenti.has(nome)) {
      await archivio.aggiungiFoto(id, nome, Buffer.from(f.contenutoBase64, 'base64'));
      presenti.add(nome);
    }
    allegati = [...presenti].filter(n => ALLEGATO_DELL_APP.test(n)).length;
  } catch (e) {
    registra('scrittura_foto', e);
    return risposta(500, { esito: 'errore_scrittura_foto' });
  }

  const numero = Math.max(Number(seg.NumeroFoto) || 0, allegati);
  if (numero !== (Number(seg.NumeroFoto) || 0)) {
    try {
      await archivio.aggiornaSegnalazione(id, { NumeroFoto: numero });
    } catch (e) {
      registra('scrittura_segnalazione', e);
      return risposta(500, { esito: 'errore_scrittura_segnalazione' });
    }
  }

  try {
    await archivio.creaIntervento({
      Title: AZIONE_FOTO,
      IdSegnalazione: d.idSegnalazione,
      RigaSegnalazione: id,
      IdClient: d.idClient,
      Azione: AZIONE_FOTO,
      Operatore: testo(d.operatore, 255),
      PassaA: '',
      Testo: String(d.idPasso),
      DataIntervento: cifre14(d.dataIntervento),
      NumeroFoto: 1,
      IdDispositivo: testo(d.idDispositivo, 255),
      VersioneApp: testo(d.versioneApp, 255),
    });
  } catch (e) {
    registra('scrittura_intervento', e);
    return risposta(500, { esito: 'errore_scrittura_intervento' });
  }
  return risposta(200, { esito: 'ok', idSegnalazione: d.idSegnalazione, id, azione: AZIONE_FOTO, numeroFoto: numero });
}

// --- Elenco: le segnalazioni, o la storia di una ----------------------------

export function perApp(s) {
  return {
    id: s.ID,
    idSegnalazione: s.IdSegnalazione || '',
    // Vuoto per le segnalazioni aperte prima della 0.46.0, o finché la
    // colonna non c'è: l'app mostra allora l'inizio del testo.
    titolo: s[COLONNA_TITOLO] || '',
    // AAAA-MM-GG, o vuoto (dalla 0.63.0).
    dataPrevista: giornoDaLista(s[COLONNA_DATA_PREVISTA]),
    commessa: s.Commessa || '',
    ambito: s.Ambito || '',
    piano: s.Piano || '',
    unita: s.Unita || '',
    parteComune: s.ParteComune || '',
    testo: s.Testo || '',
    apertaDa: s.ApertaDa || '',
    apertaIl: s.ApertaIl || '',
    stato: s.Stato || '',
    toccaA: s.ToccaA || '',
    ultimoIntervento: s.UltimoIntervento || '',
    ultimoOperatore: s.UltimoOperatore || '',
    ultimaNota: s.UltimaNota || '',
    chiusaDa: s.ChiusaDa || '',
    chiusaIl: s.ChiusaIl || '',
    numeroFoto: Number(s.NumeroFoto) || 0,
  };
}

// --- Storico degli invii (dalla 0.46.0) ---------------------------------------
//
// Il telefono che ha perso lo storico lo rilegge da qui: gli invii confermati
// di QUEL dispositivo (la chiave che viaggia già in ogni invio, `IdDispositivo`)
// negli ultimi 60 giorni, dalla raccolta `BolleInArrivo` o `FotoCantiere`.
// Passa dalla funzione dell'elenco, con lo stesso indirizzo e lo stesso token
// delle segnalazioni: un percorso nuovo avrebbe una chiave di funzione sua, e
// i telefoni dovrebbero riceverla (Francesco, 02/12/2026: «non voglio che Paolo
// e Rosario debbano rifare la procedura»). Le funzioni di prima della 0.46.0
// ignorano il campo `storico` e rispondono con l'elenco: l'app lo riconosce da
// `modalita`.
//
// Le righe portano solo quello che serve a ridisegnare lo storico: niente
// immagini (non si riscaricano) e niente nota libera delle bolle.
function rigaStorico(tipo, r) {
  const comuni = {
    idClient: r.IdClient || '',
    commessa: r.Commessa || '',
    fase: r.Fase || '',
    operatore: r.Operatore || '',
    dataScatto: r.DataScatto || '',
    progressivo: Number.isFinite(Number(r.Progressivo)) && r.Progressivo !== null && r.Progressivo !== '' ? Number(r.Progressivo) : null,
    arrivatoIl: r.Created || '',
  };
  // `BolleInArrivo` non ha colonne per la bolla a più pagine (riscontro del
  // 02/12/2026; la raccolta è del Magazzino e qui non si cambia): ogni pagina
  // arrivata torna come una bolla a sé, di una pagina, con la sua chiave.
  if (tipo === 'bolle') {
    return { ...comuni, idBolla: r.IdClient || '', pagina: 1, pagine: 1 };
  }
  return {
    ...comuni,
    piano: r.Piano || null,
    unita: r.Unita || null,
    prospetto: r.Prospetto || null,
    scala: r.Scala || null,
    genere: r.Genere || 'foto',
    nota: r.Nota || '',
  };
}

async function leggiStorico(d, archivio, ora, registra, contesto = null) {
  if (!STORICI.includes(d.storico)) return risposta(400, { esito: 'payload_incompleto', campo: 'storico' });
  // L'id del dispositivo è un GUID: finisce in un filtro OData, quindi si
  // stringe come gli altri identificativi.
  if (!ID_VALIDO.test(String(d.idDispositivo || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idDispositivo' });
  // Con la firma (dalla 0.66.0) solo lo storico di QUESTO dispositivo: l'id
  // scritto al momento della registrazione (`IdDispositivo` della sua riga).
  if (contesto && contesto.riga && String(contesto.riga.IdDispositivo || '') !== d.idDispositivo) {
    return risposta(403, { esito: 'storico_di_altro_dispositivo' });
  }
  if (typeof archivio.storicoInvii !== 'function') return risposta(500, { esito: 'errore_lettura_storico' });
  const dal = new Date(ora.getTime() - GIORNI_STORICO * 86400000);
  try {
    const righe = await archivio.storicoInvii(d.storico, d.idDispositivo, dal);
    return risposta(200, {
      esito: 'ok',
      modalita: 'storico',
      storico: d.storico,
      idDispositivo: d.idDispositivo,
      giorni: GIORNI_STORICO,
      // Solo le righe con un IdClient: è la chiave con cui il telefono le
      // riconosce, e una riga senza non si potrebbe confrontare con niente.
      righe: righe.map(r => rigaStorico(d.storico, r)).filter(r => r.idClient),
    });
  } catch (e) {
    registra('lettura_storico', e);
    return risposta(500, { esito: 'errore_lettura_storico' });
  }
}

// --- Foto: miniature, foto intera, ultime foto del cantiere (dalla 0.47.0) --------
//
// Specifica 0.47.0 §2 e §3 (decisioni 1 e 2 di Francesco del 02/12/2026: «Tutte
// come i consigli»). Passa dalla stessa funzione dell'elenco, con lo stesso
// codice: niente da rifare sui telefoni. Le funzioni di prima ignorano il campo
// `foto` e rispondono con l'elenco o con la storia: l'app lo riconosce da
// `modalita` (o, per la foto intera, dal tipo della risposta).
//
// Nessuna copia: la miniatura si fa al momento dall'originale (src/miniature.js)
// e la foto intera è l'originale. Niente si scrive, né qui né su SharePoint.
export const MINIATURE_PER_SCHEDA = 12;
export const FOTO_CANTIERE_PER_VOLTA = 30;
export const GIORNI_FOTO_CANTIERE = 7;
// Oltre queste righe in `giorni` per un cantiere non si legge: il totale
// diventa «almeno» (`troncato` nella risposta), non un numero falso.
export const MASSIMO_RIGHE_FOTO_CANTIERE = 1000;
// Oltre questo peso la foto intera non si manda al telefono (caso
// `foto_troppo_grande`, con la sua frase nell'app).
export const MASSIMO_INTERA = 12 * 1024 * 1024;
// Quante foto si scaricano insieme per fare le miniature di una scheda.
const SCARICHI_INSIEME = 4;
const COMMESSA_VALIDA = /^[A-Za-z0-9][A-Za-z0-9.]{1,15}$/;
// Il nome di un allegato: quelli dell'app sono `idClient.jpg`; quelli messi a
// mano dalla lista possono avere spazi, apostrofi, lettere accentate. Fuori
// solo barre, caratteri di controllo e quelli che SharePoint non ammette nei
// nomi; l'apostrofo nell'indirizzo REST si raddoppia (sharepoint.js, tralApici).
const NOME_ALLEGATO_VALIDO = /^[^\s./\\:*?"<>|#%\u0000-\u001f\u007f][^/\\:*?"<>|#%\u0000-\u001f\u007f]{0,127}$/u;
const ESTENSIONE_FOTO = /\.(jpe?g|png|heic|heif|webp)$/i;

// Le foto di una segnalazione nell'ordine in cui sono arrivate: dalla 0.44.0 il
// nome dell'allegato è l'idClient della riga `foto` della storia, e l'ordine
// della storia è quello di arrivo. Le foto portate dentro un passo da una 0.43.x
// si chiamano `idClient8-n.jpg` (otto caratteri dell'idClient del passo): stanno
// al posto del passo. Quelle che la storia non nomina (aggiunte a mano dalla
// lista) vanno in fondo, per nome.
export function ordinaFoto(nomi, interventi = []) {
  const posizione = new Map();
  interventi.forEach((i, n) => {
    if (i.IdClient && !posizione.has(`${i.IdClient}.jpg`)) posizione.set(`${i.IdClient}.jpg`, n);
    if (i.IdClient && i.Azione !== AZIONE_FOTO && !posizione.has(String(i.IdClient).slice(0, 8))) {
      posizione.set(String(i.IdClient).slice(0, 8), n);
    }
  });
  const dove = nome => {
    if (posizione.has(nome)) return posizione.get(nome);
    const m = /^([A-Za-z0-9]{8})-(\d+)\.jpg$/.exec(nome);
    return m && posizione.has(m[1]) ? posizione.get(m[1]) + Number(m[2]) / 1000 : Infinity;
  };
  return [...nomi].sort((a, b) => {
    const pa = dove(a);
    const pb = dove(b);
    return pa === pb ? a.localeCompare(b) : pa - pb;
  });
}

async function aGruppi(elementi, quanti, lavoro) {
  const risultati = new Array(elementi.length);
  let prossimo = 0;
  const operaio = async () => {
    while (prossimo < elementi.length) {
      const i = prossimo++;
      risultati[i] = await lavoro(elementi[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(quanti, elementi.length) }, operaio));
  return risultati;
}

// Una miniatura, o la ragione per cui non c'è: mai un'eccezione, perché una
// foto illeggibile non deve togliere le altre dalla scheda.
async function unaMiniatura(nome, scarica, registra, misura) {
  let byte;
  try {
    byte = await scarica();
  } catch (e) {
    registra('lettura_foto', e);
    return { nome, errore: 'errore_lettura' };
  }
  if (!byte) return { nome, errore: 'allegato_sparito' };
  // Tre casi distinti, ognuno con la sua frase nell'app: il file non è un JPEG
  // (il tipo deciso dai byte), è un JPEG che il decodificatore non sa leggere
  // (variante non gestita o file rovinato: il motivo viaggia), oppure un guasto
  // imprevisto del decodificatore.
  const tipo = tipoDaiByte(byte);
  if (tipo !== 'image/jpeg') return { nome, errore: 'formato_non_leggibile', motivo: tipo || 'tipo sconosciuto' };
  try {
    const m = miniatura(byte, misura);
    return { nome, tipo: tipoDaiByte(m.byte), dati: m.byte.toString('base64'), byte: m.byte.length, larghezza: m.larghezza, altezza: m.altezza };
  } catch (e) {
    if (e instanceof ErroreMiniatura && e.caso === 'troppo_grande') return { nome, errore: 'foto_troppo_grande', motivo: e.message };
    if (e instanceof ErroreMiniatura) return { nome, errore: 'jpeg_non_leggibile', motivo: e.message };
    registra('miniatura', e);
    return { nome, errore: 'errore_miniatura' };
  }
}

// La foto intera in binario, col tipo deciso dai byte.
function fotoIntera(byte) {
  if (!byte) return risposta(404, { esito: 'allegato_sparito' });
  if (byte.length > MASSIMO_INTERA) return risposta(413, { esito: 'foto_troppo_grande', byte: byte.length });
  return { stato: 200, corpo: null, binario: byte, tipo: tipoDaiByte(byte) || 'application/octet-stream' };
}

async function leggiFotoSegnalazione(d, archivio, registra) {
  if (!ID_VALIDO.test(String(d.idSegnalazione || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idSegnalazione' });
  if (d.nome !== undefined && !NOME_ALLEGATO_VALIDO.test(String(d.nome))) return risposta(400, { esito: 'payload_incompleto', campo: 'nome' });
  if (d.formato === 'intera' && d.nome === undefined) return risposta(400, { esito: 'payload_incompleto', campo: 'nome' });
  let seg;
  try {
    seg = await archivio.cercaSegnalazione(d.idSegnalazione);
  } catch (e) {
    registra('lettura_foto', e);
    return risposta(500, { esito: 'errore_lettura_foto' });
  }
  if (!seg) return risposta(404, { esito: 'segnalazione_sconosciuta' });
  const scarica = nome => () => archivio.scaricaAllegato(seg.ID, nome);
  const base = { esito: 'ok', modalita: 'foto', foto: 'segnalazione', idSegnalazione: d.idSegnalazione };

  if (d.formato === 'intera') {
    try {
      return fotoIntera(await scarica(d.nome)());
    } catch (e) {
      registra('lettura_foto', e);
      return risposta(500, { esito: 'errore_lettura_foto' });
    }
  }
  if (d.nome !== undefined) {
    return risposta(200, { ...base, formato: 'miniatura', miniature: [await unaMiniatura(d.nome, scarica(d.nome), registra)] });
  }
  let nomi;
  // Le foto con un nome che il server non sa chiedere non spariscono in
  // silenzio: si contano e l'app lo dice.
  let escluse = 0;
  try {
    const foto = (await archivio.fotoPresenti(seg.ID)).filter(n => ESTENSIONE_FOTO.test(n));
    nomi = foto.filter(n => NOME_ALLEGATO_VALIDO.test(n));
    escluse = foto.length - nomi.length;
  } catch (e) {
    registra('lettura_foto', e);
    return risposta(500, { esito: 'errore_lettura_foto' });
  }
  try {
    nomi = ordinaFoto(nomi, await archivio.storia(d.idSegnalazione));
  } catch (e) {
    // Senza la storia l'ordine è per nome: le foto si vedono lo stesso.
    registra('lettura_storia_foto', e);
    nomi = ordinaFoto(nomi);
  }
  const prime = nomi.slice(0, MINIATURE_PER_SCHEDA);
  const miniature = await aGruppi(prime, SCARICHI_INSIEME, nome => unaMiniatura(nome, scarica(nome), registra));
  return risposta(200, { ...base, formato: 'miniatura', totale: nomi.length, escluse, nomi, miniature });
}

export function rigaFotoCantiere(r) {
  return {
    idClient: r.IdClient || '',
    fase: r.Fase || '',
    piano: r.Piano || '',
    unita: r.Unita || '',
    prospetto: r.Prospetto || '',
    scala: r.Scala || '',
    operatore: r.Operatore || '',
    dataScatto: r.DataScatto || '',
    arrivatoIl: r.Created || '',
    genere: r.Genere || 'foto',
    tipo: r.Tipo || '',
  };
}

// Il file di una riga della raccolta delle foto, in miniatura o intero. `riga` è null se la
// foto non c'è. Lo usa anche src/riunione.js, che la riga la trova da sé e chiede miniature
// più grandi (`misura`).
export async function rispostaFileFoto(riga, nome, formato, archivio, registra, misura) {
  // La dimensione arriva da `$expand=File` come stringa (`File.Length`).
  const dimensione = riga && riga.File ? Number(riga.File.Length) || 0 : 0;
  const scarica = () => (riga && riga.FileRef ? archivio.scaricaFile(riga.FileRef) : Promise.resolve(null));
  if (formato === 'intera') {
    if (riga && dimensione > MASSIMO_INTERA) return risposta(413, { esito: 'foto_troppo_grande', byte: dimensione });
    try {
      return fotoIntera(await scarica());
    } catch (e) {
      registra('lettura_foto', e);
      return risposta(500, { esito: 'errore_lettura_foto' });
    }
  }
  let m;
  if (riga && riga.Genere === 'video') m = { nome, errore: 'video' };
  else if (riga && dimensione > MASSIMO_BYTE_ORIGINALE) m = { nome, errore: 'foto_troppo_grande' };
  else m = await unaMiniatura(nome, scarica, registra, misura);
  return risposta(200, { esito: 'ok', modalita: 'foto', foto: 'cantiere', formato: 'miniatura', miniature: [m] });
}

async function leggiFotoCantiere(d, archivio, ora, registra) {
  if (!COMMESSA_VALIDA.test(String(d.commessa || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'commessa' });
  if (d.formato !== undefined) {
    if (!ID_VALIDO.test(String(d.nome || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'nome' });
    let riga;
    try {
      riga = await archivio.fileFotoCantiere(d.commessa, d.nome);
    } catch (e) {
      registra('lettura_foto', e);
      if (d.formato === 'intera') return risposta(500, { esito: 'errore_lettura_foto' });
      return risposta(200, { esito: 'ok', modalita: 'foto', foto: 'cantiere', formato: 'miniatura', miniature: [{ nome: d.nome, errore: 'errore_lettura' }] });
    }
    return rispostaFileFoto(riga, d.nome, d.formato, archivio, registra);
  }
  const giorni = d.giorni === undefined ? GIORNI_FOTO_CANTIERE : Number(d.giorni);
  if (!Number.isInteger(giorni) || giorni < 1 || giorni > 30) return risposta(400, { esito: 'payload_incompleto', campo: 'giorni' });
  const da = d.da === undefined ? 0 : Number(d.da);
  if (!Number.isInteger(da) || da < 0) return risposta(400, { esito: 'payload_incompleto', campo: 'da' });
  // «Solo le mie» (dalla 0.48.0, specifica §1): il filtro per operatore si fa
  // qui, sulle righe lette. La risposta ripete `operatore`: un'app che lo ha
  // chiesto e non lo ritrova sa di parlare con funzioni di prima, che le
  // avrebbero date tutte.
  if (d.operatore !== undefined && (typeof d.operatore !== 'string' || !d.operatore.trim() || d.operatore.length > 100)) {
    return risposta(400, { esito: 'payload_incompleto', campo: 'operatore' });
  }
  const soloDi = d.operatore === undefined ? '' : d.operatore.trim();
  try {
    const lette = await archivio.fotoCantiere(d.commessa, new Date(ora.getTime() - giorni * 86400000), MASSIMO_RIGHE_FOTO_CANTIERE);
    const righe = lette.slice(0, MASSIMO_RIGHE_FOTO_CANTIERE).map(rigaFotoCantiere).filter(r => r.idClient)
      .filter(r => !soloDi || r.operatore === soloDi);
    return risposta(200, {
      esito: 'ok', modalita: 'foto', foto: 'cantiere', commessa: d.commessa, giorni,
      ...(soloDi ? { operatore: soloDi } : {}),
      totale: righe.length, troncato: lette.length >= MASSIMO_RIGHE_FOTO_CANTIERE, da, righe: righe.slice(da, da + FOTO_CANTIERE_PER_VOLTA),
    });
  } catch (e) {
    registra('lettura_foto_cantiere', e);
    return risposta(500, { esito: 'errore_lettura_foto' });
  }
}

async function leggiFoto(d, archivio, ora, registra) {
  if (d.formato !== undefined && d.formato !== 'miniatura' && d.formato !== 'intera') {
    return risposta(400, { esito: 'payload_incompleto', campo: 'formato' });
  }
  if (d.foto === 'segnalazione') return leggiFotoSegnalazione(d, archivio, registra);
  if (d.foto === 'cantiere') return leggiFotoCantiere(d, archivio, ora, registra);
  return risposta(400, { esito: 'payload_incompleto', campo: 'foto' });
}

export async function leggi(dati, archivio, { token, ora = new Date(), registra = () => {}, notifiche = null, identita = null }) {
  if (!dati || !tokenValido(token, dati.token)) return risposta(401, { esito: 'token_non_valido' });
  // Dalla 0.66.0 ogni lettura firmata controlla il modulo della persona del
  // dispositivo (moduloDellaLettura); con la firma l'operatore — «solo le mie»,
  // l'iscrizione alle notifiche — è la persona del dispositivo.
  const chi = await chiFirma(dati, identita, 'segnalazioni-elenco', { registra, modulo: moduloDellaLettura });
  if (chi.rifiuto) return chi.rifiuto;
  const { d } = chi;
  // «Ultime foto del cantiere» (correzione della 0.66.2): chiFirma mette sempre
  // la persona del dispositivo in `operatore`, e fino alla 0.66.1 la lettura la
  // prendeva per «Solo le mie» anche quando l'app non l'aveva chiesto: chi
  // firmava vedeva solo le sue foto. Il filtro vale solo se l'app manda
  // `operatore`; allora è la persona del dispositivo, non il nome scritto.
  if (d.foto === 'cantiere' && dati.operatore === undefined) delete d.operatore;
  // Dalla 0.62.0: il menù «Deve passare a» dei dispositivi registrati. Senza
  // l'identità (funzione di prima) `nomi` è null e l'app tiene l'elenco fisso.
  if (d.destinatari !== undefined) {
    if (!identita) return risposta(200, { esito: 'ok', modalita: 'destinatari', nomi: null });
    try {
      return risposta(200, {
      esito: 'ok', modalita: 'destinatari', nomi: await identita.destinatariSegnalazioni(),
      // Dalla 0.63.0 (§8): a chi si passa «Lavoro finito».
      supervisori: typeof identita.supervisoriSegnalazioni === 'function' ? await identita.supervisoriSegnalazioni() : [],
    });
    } catch (e) {
      registra('destinatari', e);
      return risposta(500, { esito: 'errore_lettura' });
    }
  }
  if (d.storico !== undefined) return leggiStorico(d, archivio, ora, registra, chi.contesto);
  // Non si sa quale delle due letture è giusta (src/archivio-segnalazioni.js): elenco,
  // storia e foto delle segnalazioni non si danno. L'app tiene l'elenco che ha già.
  if (archivio.nonSiLegge && d.notifiche === undefined && d.foto !== 'cantiere') return risposta(503, { esito: ESITO_FERMO });
  if (d.foto !== undefined) return leggiFoto(d, archivio, ora, registra);
  // Le notifiche (dalla 0.48.0): chiave pubblica, iscrizione, iscrizione tolta.
  if (d.notifiche !== undefined) {
    if (!notifiche) return risposta(200, { esito: 'notifiche_non_attive', modalita: 'notifiche' });
    return notifiche.richiesta(d);
  }
  try {
    if (d.idSegnalazione) {
      if (!ID_VALIDO.test(String(d.idSegnalazione))) return risposta(400, { esito: 'payload_incompleto', campo: 'idSegnalazione' });
      const interventi = await archivio.storia(d.idSegnalazione);
      // Dalla 0.48.0 la storia porta anche i to do della segnalazione, letti
      // dalle righe `Task` per `TaskRif` (null se la lettura non riesce: la
      // storia arriva lo stesso).
      const todo = await todoDellaSegnalazione(d.idSegnalazione, archivio, registra);
      return risposta(200, {
        esito: 'ok',
        modalita: 'storia',
        idSegnalazione: d.idSegnalazione,
        todo,
        // Dalla 0.44.0 anche `idClient` e `idPasso`: la scheda raccoglie le
        // righe `foto` nel passo a cui appartengono. Il testo di una riga
        // `foto` è l'idPasso: esce vuoto, perché i telefoni ancora alla 0.43.x
        // mostrano il testo così com'è.
        interventi: interventi.map(i => {
          const eFoto = i.Azione === AZIONE_FOTO;
          return {
            azione: i.Azione || '', operatore: i.Operatore || '', passaA: i.PassaA || '',
            testo: eFoto ? '' : (i.Testo || ''),
            data: i.DataIntervento || '', numeroFoto: Number(i.NumeroFoto) || 0,
            idClient: i.IdClient || '', idPasso: eFoto ? (i.Testo || '') : '',
          };
        }),
      });
    }
    const dal = new Date(ora.getTime() - GIORNI_CHIUSE * 86400000);
    const segnalazioni = await archivio.elenco(dal);
    return risposta(200, { esito: 'ok', modalita: 'elenco', segnalazioni: segnalazioni.map(perApp) });
  } catch (e) {
    registra('lettura_elenco', e);
    return risposta(500, { esito: 'errore_lettura_elenco' });
  }
}
