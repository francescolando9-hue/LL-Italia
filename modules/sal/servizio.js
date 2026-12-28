// Il collegamento del modulo SAL con la funzione `sal` (dalla 0.63.0, consegna
// 0.63.0 §3).
//
// Indirizzo e codice: quelli delle segnalazioni, già sui dispositivi col QR di
// configurazione. L'indirizzo della funzione è quello dell'elenco con `sal` al
// posto di `segnalazioni-elenco`, con la stessa chiave (`code=`). La richiesta
// porta la firma del dispositivo (`llitalia-1`): senza un dispositivo
// registrato il SAL non si legge.
//
// Niente copie: prezzi e importi sono riservati. Le risposte vivono solo nella
// vista: niente IndexedDB, localStorage o cache del service worker (che le POST
// non le tocca, e `/api/sal` lo dice anche per una GET futura).
import { accessoServer } from '../../core/storico-server.js';
import { fetchFunzioni } from '../../core/ripresa.js';
import { chiaveTelefono, firmaConTelefono, chiaveSupportata } from '../../core/chiave-telefono.js';
import { testoDaFirmare, nuovoNonce, comeDalServer } from '../../core/firma.js';
import { effettiRifiutoIdentita, FRASI_ACCESSO } from '../../core/accesso.js';
import { nascondiTecnico, FRASE_ELENCO_NON_AGGIORNATO } from '../../core/tecnico.js';
import { daPc } from '../../core/schermo.js';

const SCADENZA_MS = 30000;

// I casi della firma e della rete hanno già la loro frase in core/accesso.js.
const DA_ACCESSO = [
  'rete', 'non_configurato', 'chiave_non_supportata', 'scaduta', 'non_raggiungibile', 'token_non_valido',
  'payload_incompleto', 'istante_fuori_finestra', 'telefono_sconosciuto', 'chiave_non_valida', 'impronta_diversa',
  'firma_non_valida', 'nonce_ripetuto', 'errore_nonce', 'errore_telefoni',
];

// Le frasi: una per caso. Il collaudo 61 controlla che ogni esito che la
// funzione può dare (si legge funzioni/src/sal.js) abbia la sua.
export const FRASI = {
  ...Object.fromEntries(DA_ACCESSO.map(c => [c, FRASI_ACCESSO[c]])),
  chiave_funzione_rifiutata: 'Il SAL non è configurato bene: avvisa Francesco.',
  // «Apri dal server» (azione `documento`, lo sportello dei file).
  sportello_non_abilitato: 'Questo pulsante non è per te.',
  sportello_non_attivo: 'Lo sportello dei file è spento: apri il file dal PC.',
  sportello_non_configurato: 'Lo sportello dei file non è ancora configurato: apri il file dal PC.',
  sportello_spento: 'Il server ora non risponde: riprova fra poco o apri il file dal PC.',
  sportello_scaduto: 'Il server ci mette troppo a rispondere: riprova fra poco.',
  sportello_non_allineato: 'Lo sportello non è allineato: avvisa Francesco.',
  documento_non_disponibile: 'Questo file non risulta registrato: apri il file dal PC.',
  percorso_non_ammesso: 'Questo file non si apre dallo sportello: aprilo dal PC.',
  file_non_trovato: 'Il file non c\'è più nella sua cartella: controlla dal PC.',
  file_troppo_grande: 'File troppo grande: aprilo dal PC.',
  documento_troppo_grande: 'File troppo grande: aprilo dal PC.',
  contenuto_non_valido: 'Il file non è nel formato atteso: aprilo dal PC.',
  estensione_non_ammessa: 'Questo file non si apre dallo sportello: aprilo dal PC.',
  cartella_non_ammessa: 'Questo file non si apre dallo sportello: aprilo dal PC.',
  cartella_esclusa: 'Questo file non si apre dallo sportello: aprilo dal PC.',
  collegamento_fuori: 'Questo file non si apre dallo sportello: aprilo dal PC.',
  accesso_negato: 'Lo sportello non ha il permesso di leggere questo file: avvisa Francesco.',
  passaggio_negato: 'Allo sportello manca il permesso sulle cartelle sopra questo file: avvisa Francesco.',
  errore_lettura: 'Lo sportello non riesce a leggere il file: riprova o aprilo dal PC.',
  radice_non_raggiungibile: 'Il PC dello sportello non raggiunge il server: riprova fra poco.',
  sportello_fermato: 'Lo sportello è fermo: aprilo dal PC.',
  registro_non_scrivibile: 'Lo sportello è fermo: avvisa Francesco.',
  risposta_non_valida: 'La risposta del server non è valida: riprova o avvisa Francesco.',
  errore_sportello: 'Lo sportello non risponde bene: riprova o avvisa Francesco.',
  funzione_assente: 'Il SAL non è ancora attivo: avvisa Francesco.',
  errore_identita: 'Il servizio non riconosce i dispositivi: avvisa Francesco.',
  errore_avvio: 'Il SAL è fermo: avvisa Francesco.',
  persona_non_attiva: 'La tua persona è disattivata: chiedi a Francesco.',
  dispositivo_non_registrato: 'Per validare serve un dispositivo registrato: registralo dalle impostazioni.',
  modulo_spento: 'Il SAL è spento per te: chiedi a Francesco.',
  non_girato: 'Questo conteggio non è stato girato a te.',
  non_supervisore: 'Lo può fare solo chi supervisiona il SAL.',
  conteggio_non_trovato: 'Questo conteggio non c\'è più: il giro può averlo sostituito. Torna all\'elenco.',
  conteggio_non_lavorabile: 'Questo conteggio ora non si gira né si valida (stato: {stato}).',
  persona_sconosciuta: 'Questa persona non c\'è più nel gestionale.',
  persona_disattivata: '{persona} è disattivata: non riceve conteggi.',
  persona_senza_sal: '{persona} non ha il SAL: accendilo nel gestionale.',
  gia_girato: 'Già girato a {persona}.',
  esito_mancante: 'Scegli com\'è la riga.',
  nota_obbligatoria: 'Con «Non va bene» scrivi cosa non torna.',
  nota_lunga: 'La nota è troppo lunga: al massimo 500 caratteri.',
  riga_non_trovata: 'Questa riga non c\'è più nel conteggio: ricarica la scheda.',
  riga_sospesa: 'Questa riga è nel registro: si decide in Storico › Righe del registro.',
  bozza_non_pronta: 'La bozza non si può ancora chiedere: {motivo}.',
  solo_gemelle: 'La prova di scrittura si fa solo sulle liste di prova.',
  // Dalla 0.63.1: la scelta per un conteggio Sospeso.
  conteggio_non_sospeso: 'Questo conteggio non aspetta più una decisione (stato: {stato}): ricarica la scheda.',
  decisione_non_attiva: 'La scelta dall\'app non è ancora attiva: la si accende quando il giro è pronto a riceverla.',
  // Dalla 0.63.2: «Invia al fornitore» (testi del Designer, 10/12/2026 10:46).
  invio_non_attivo: "Invio dall'app non ancora attivo: per ora invia il PDF a mano.",
  sal_non_trovato: "Questo SAL non è più nell'elenco: aggiorna l'elenco.",
  manca_indirizzo: "Manca l'indirizzo del fornitore: invia il PDF a mano.",
  manca_pdf: "Manca il PDF del SAL: il pulsante si accende quando c'è.",
  gia_inviato: "Questo SAL è già stato inviato: aggiorna l'elenco per inviarlo di nuovo.",
  // Dalla 0.65.1: il blocco della storia anche nella funzione.
  sal_della_storia: "Questo SAL è di prima degli invii dall'app: risulta già inviato e non si manda di nuovo da qui. Aggiorna l'elenco.",
  gia_inviato_posta: "Questo SAL risulta già mandato per posta: non si manda di nuovo dall'app. Aggiorna l'elenco.",
  // Dalla 0.65.1: «Apri il PDF» (azione `pdf-inviato`). Frasi del Designer
  // (DESIGN.md, «percorso unico, dalla 0.65.1»): da PC «Non si apre da qui:
  // copia il percorso e incollalo in Esplora file.»; al telefono (dove «Copia
  // il percorso» non c'è) «Dal telefono questo file non si apre: aprilo dal
  // PC.». Le sceglie `fraseDi` (FRASI_PDF_TELEFONO). Non PDF e permesso negato
  // non si risolvono da sé: «avvisa Francesco».
  pdf_non_inviato: 'Non si apre da qui: copia il percorso e incollalo in Esplora file.',
  pdf_non_trovato: 'Non si apre da qui: copia il percorso e incollalo in Esplora file.',
  pdf_troppo_grande: 'Non si apre da qui: copia il percorso e incollalo in Esplora file.',
  pdf_non_pdf: 'Il file mandato al fornitore non è un PDF: avvisa Francesco.',
  pdf_accesso_negato: 'Manca il permesso di leggere i PDF inviati: avvisa Francesco.',
  errore_pdf: 'Non si apre da qui: copia il percorso e incollalo in Esplora file.',
  // Dalla 0.65.1 (seconda parte): la decisione dell'importo sulla riga.
  riferimento_assente: 'Questa riga non ha un prezzo di riferimento: si paga il dichiarato, oppure non si paga in questo SAL.',
  // Le liste (con `lista`).
  occupato: FRASE_ELENCO_NON_AGGIORNATO,
  errore_lista: FRASE_ELENCO_NON_AGGIORNATO,
  lettura_negata: 'Manca il permesso di leggere {lista}: avvisa Francesco.',
  scrittura_negata: 'Manca il permesso di scrivere {lista}: avvisa Francesco.',
  lista_non_trovata: '{Elenco} non si trova: avvisa Francesco.',
  campi_mancanti: '{Elenco} è cambiato e non si legge più: avvisa Francesco.',
  soglia: '{Elenco} è troppo lungo per essere letto tutto: avvisa Francesco.',
  // Modulo rifatto: le correzioni delle righe, sul database.
  correzioni_non_attive: 'Le correzioni delle righe non sono ancora accese: per ora scegli fra dichiarato e riferimento.',
  riga_divisa: 'Questa riga è già divisa: correggi le sue parti, oppure ripristinala.',
  bozza_da_script: 'La bozza si prepara da sola, senza approvare.',
  tabella_non_trovata: 'Le correzioni non si trovano nel database: avvisa Francesco.',
  database_non_configurato: 'Il database delle correzioni non è configurato: avvisa Francesco.',
  scrittura_rifiutata: 'Il database non ha accettato la correzione: avvisa Francesco.',
  dato_non_disponibile: 'Il database delle correzioni non risponde adesso: riprova tra poco.',
  inatteso: 'Risposta inattesa dal servizio: riprova tra poco, e se si ripete avvisa Francesco.',
};

// Le liste con le parole di chi le usa, mai col nome della lista.
export const NOMI_LISTE = {
  conteggi: 'i conteggi', righe: 'le righe dei conteggi', validazioni: 'le validazioni', richieste: 'le richieste di bozza',
  sospese: 'il registro delle righe da verificare', emessi: 'i SAL emessi',
  // Dalla 0.65.0 la raccolta della posta inviata (la funzione la chiama `emissioni`).
  emissioni: 'i PDF inviati ai fornitori',
  // Modulo rifatto: le correzioni delle righe (database, schema sal).
  correzioni: 'le correzioni delle righe',
};
const ELENCHI = {
  conteggi: 'l\'elenco dei conteggi', righe: 'l\'elenco delle righe', validazioni: 'l\'elenco delle validazioni', richieste: 'l\'elenco delle richieste di bozza',
  sospese: 'il registro delle righe da verificare', emessi: 'l\'elenco dei SAL emessi', emissioni: 'l\'elenco dei PDF inviati',
  correzioni: 'l\'elenco delle correzioni',
};
// Il motivo per cui la bozza non si chiede, in parole (statoBozza in src/sal.js).
export const MOTIVI_BOZZA = {
  stato: 'il conteggio non è in uno stato da bozza',
  senza_righe: 'il conteggio non ha righe',
  mancanti: 'ci sono righe senza validazione',
  da_rivedere: 'ci sono righe «Da rivedere»',
  nessuna_approvata: 'nessuna riga è «Va bene»',
  // Dalla 0.65.1 (SAL, 11/12/2026): righe tutte «Rimandata» o «Non va bene».
  nessuna_da_pagare: 'nessuna riga da pagare in questo SAL',
};

// `decisione_non_attiva` su `valida` (dalla 0.65.1): «Pago il riferimento» e
// «Non la pago in questo SAL» col giro che non li conosce ancora. La stessa
// risposta su `decidi` (il Sospeso) tiene la frase di FRASI.
export const FRASE_DECISIONE_SPENTA = 'Questa scelta arriva quando il giro dei SAL la conosce: per ora si può solo pagare il dichiarato.';
// Al telefono «Copia il percorso» non c'è: i PDF che non si aprono dicono di aprirli dal PC.
export const FRASE_PDF_TELEFONO = 'Dal telefono questo file non si apre: aprilo dal PC.';
const PDF_DAL_PC = ['pdf_non_inviato', 'pdf_non_trovato', 'pdf_troppo_grande', 'errore_pdf'];

const maiuscola = s => s.charAt(0).toUpperCase() + s.slice(1);

export function fraseDi(errore) {
  const caso = errore && Object.prototype.hasOwnProperty.call(FRASI, errore.caso) ? errore.caso : 'inatteso';
  if (caso === 'decisione_non_attiva' && errore.azione === 'valida') return FRASE_DECISIONE_SPENTA;
  if (PDF_DAL_PC.includes(caso) && !daPc()) return nascondiTecnico(FRASE_PDF_TELEFONO, caso);
  const quale = errore && errore.lista;
  const elenco = ELENCHI[quale] || 'l\'elenco';
  let motivo = MOTIVI_BOZZA[errore && errore.motivo] || 'mancano delle validazioni';
  if (errore && errore.motivo === 'mancanti' && errore.mancanti) motivo = `${errore.mancanti === 1 ? 'c\'è 1 riga' : `ci sono ${errore.mancanti} righe`} senza validazione`;
  const testo = FRASI[caso]
    .replace('{lista}', NOMI_LISTE[quale] || 'l\'elenco')
    .replace('{Elenco}', maiuscola(elenco))
    .replace('{persona}', (errore && errore.persona) || 'Questa persona')
    .replace('{stato}', (errore && errore.statoConteggio) || '—')
    .replace('{motivo}', motivo);
  const fatti = [
    caso,
    errore && errore.stato ? `HTTP ${errore.stato}` : '',
    errore && Array.isArray(errore.campi) && errore.campi.length ? errore.campi.join(', ') : '',
    errore && errore.campo ? `campo ${errore.campo}` : '',
  ].filter(Boolean).join(', ');
  return caso === 'rete' ? testo : nascondiTecnico(testo, fatti);
}

// I casi che chiedono solo di riprovare.
export const DA_RIPROVARE = ['rete', 'scaduta', 'non_raggiungibile', 'occupato', 'errore_lista', 'nonce_ripetuto'];

function errore(caso, extra = {}) {
  const e = new Error(caso);
  e.caso = caso;
  Object.assign(e, extra);
  return e;
}

export function indirizzoSal() {
  const a = accessoServer();
  if (!a) return null;
  let url;
  try {
    url = new URL(a.indirizzo);
  } catch {
    return null;
  }
  if (!/\/segnalazioni-elenco\/?$/.test(url.pathname)) return null;
  url.pathname = url.pathname.replace(/segnalazioni-elenco\/?$/, 'sal');
  return { indirizzo: url.toString(), token: a.token };
}

// `binario` (dalla 0.65.1, azione `pdf-inviato`): la risposta buona è un PDF e
// torna come Blob, da mostrare e non da salvare (come la copia delle fatture);
// gli errori restano JSON.
export async function chiama(azione, parametri = {}, { binario = false } = {}) {
  return invia(await prepara(azione, parametri), { binario });
}

// La richiesta firmata, pronta da mandare: serve all'invio al fornitore con «Annulla», che se
// la pagina si chiude deve partire subito, senza aspettare la firma (0.71.2, guasto n. 46).
export async function prepara(azione, parametri = {}) {
  if (!chiaveSupportata()) throw errore('chiave_non_supportata');
  if (!indirizzoSal()) throw errore('non_configurato');
  if (navigator.onLine === false) throw errore('rete');
  const { indirizzo, token } = indirizzoSal();
  const chiave = await chiaveTelefono();
  if (!chiave) throw errore('telefono_sconosciuto');
  const corpo = {
    token, azione, impronta: chiave.impronta, istante: Date.now(), nonce: nuovoNonce(), parametri: comeDalServer(parametri),
  };
  corpo.firma = await firmaConTelefono(testoDaFirmare(corpo));
  return { indirizzo, corpo: JSON.stringify(corpo), azione };
}

// Manda una richiesta preparata. Con `keepalive` sopravvive alla pagina che si chiude (tipo
// text/plain: richiesta «semplice», senza controllo preliminare; la funzione legge il corpo
// come JSON comunque); fetch parte subito, prima di qualunque attesa.
export async function invia({ indirizzo, corpo, azione }, { binario = false, keepalive = false } = {}) {
  if (navigator.onLine === false) throw errore('rete');
  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), SCADENZA_MS);
  let r;
  try {
    r = await fetchFunzioni(indirizzo, {
      method: 'POST', headers: { 'Content-Type': keepalive ? 'text/plain;charset=UTF-8' : 'application/json' }, body: corpo, cache: 'no-store', signal: controllo.signal, keepalive,
    });
  } catch (e) {
    if (e && e.name === 'AbortError') throw errore('scaduta');
    throw errore(navigator.onLine === false ? 'rete' : 'non_raggiungibile');
  } finally {
    clearTimeout(timer);
  }
  if (binario && r.ok && /^application\/(pdf|vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet)\b/i.test(r.headers.get('content-type') || '')) return r.blob();
  let dati = null;
  try {
    dati = await r.json();
  } catch {
    dati = null;
  }
  if (!dati && r.status === 401) throw errore('chiave_funzione_rifiutata', { stato: r.status });
  if (!dati && r.status === 404) throw errore('funzione_assente', { stato: r.status });
  if (!r.ok || !dati || dati.esito !== 'ok') {
    const caso = dati && dati.esito ? dati.esito : 'inatteso';
    effettiRifiutoIdentita(caso, true);
    throw errore(caso, {
      azione,
      stato: r.status,
      campo: dati && dati.campo,
      lista: dati && dati.lista,
      campi: dati && dati.campi,
      persona: dati && dati.persona,
      statoConteggio: dati && typeof dati.stato === 'string' ? dati.stato : '',
      motivo: dati && dati.motivo,
      mancanti: dati && dati.mancanti,
    });
  }
  // Dal 10/12/2026 il giro scrive in RigheConteggiSal il codice della
  // lavorazione (LAV01240), non il nome: a schermo va il nome, dal master
  // (lavorazioni.js); il codice resta in `codiceLavorazione`. Un codice che il
  // master non ha si dice «Lavorazione non trovata (LAV99999)», così si vede
  // che manca (Designer, 10/12/2026 19:15, punto 8); se il master non si
  // carica, resta il codice.
  if (Array.isArray(dati.righe) && dati.righe.some(r => r && CODICE_LAV.test(String(r.lavorazione || '').trim()))) {
    const nomi = await nomiLavorazioni();
    for (const r of dati.righe) {
      const v = String((r && r.lavorazione) || '').trim();
      if (!CODICE_LAV.test(v)) continue;
      r.codiceLavorazione = v;
      r.lavorazione = nomi ? nomi[v] || lavorazioneNonTrovata(v) : v;
      if (nomi && !nomi[v]) segnaNonTrovata(r);
    }
  }
  // Dalla 0.65.1 (seconda parte) l'elenco porta i codici delle lavorazioni di
  // ogni conteggio in lavorazione (`lavorazioni`: [{ n, codice }]): le righe
  // con un codice che il master non ha vanno in `lavorazioniNonTrovate` e il
  // conteggio va fra «Conteggi da sistemare» (passi.js), finché le Fatture non
  // scelgono la lavorazione. Se il master non si carica, nessuna.
  if (Array.isArray(dati.conteggi) && dati.conteggi.some(c => c && Array.isArray(c.lavorazioni) && c.lavorazioni.length)) {
    const nomi = await nomiLavorazioni();
    for (const c of dati.conteggi) {
      const l = c && Array.isArray(c.lavorazioni) ? c.lavorazioni : [];
      c.lavorazioniNonTrovate = nomi ? [...new Set(l.filter(x => x && !nomi[String(x.codice || '').trim()]).map(x => Number(x.n)))].sort((a, b) => a - b) : [];
    }
  }
  return dati;
}

// Una riga con la lavorazione non trovata non «torna» (0.65.1, punto 6): a
// schermo è «Da verificare» (stati.js, `esitoVisto`) e resta fuori da «Va bene
// per le N righe che tornano». L'esito del giro (`esito`) non cambia: lo stato
// del conteggio lo conta il server coi colori del giro, e il server il master
// delle lavorazioni non lo ha. Così elenco, riepilogo e scheda dicono lo
// stesso stato.
export function segnaNonTrovata(r) {
  r.lavorazioneNonTrovata = true;
  if (r.esito === 'Verde' && !String(r.motivoEsito || '').trim()) r.motivoEsito = r.lavorazione;
  return r;
}

const CODICE_LAV = /^LAV\d{5}$/;
export const lavorazioneNonTrovata = codice => `Lavorazione non trovata (${codice})`;
let nomiPromessa = null;
// Il file dei nomi (60 kB) si carica solo quando serve, una volta.
function nomiLavorazioni() {
  if (!nomiPromessa) {
    nomiPromessa = import('./lavorazioni.js').then(m => m.NOMI_LAVORAZIONI).catch(() => { nomiPromessa = null; return null; });
  }
  return nomiPromessa;
}

// Un identificativo per evento (giro o validazione): una richiesta ripetuta per
// la rete caduta non si raddoppia sul server.
export const nuovoIdEvento = () => crypto.randomUUID();
