// Invio della coda del modulo Foto verso il proprio flow.
// Una foto esce dalla coda SOLO a conferma del server; idClient univoco per
// foto, che il flow può usare per la deduplica.
import * as coda from './coda.js';
import { impostazioniFoto, normalizzaEndpoint, dimenticaFlowFoto } from './impostazioni.js';
import { creaCanale } from '../../core/ponte.js';
import { TIPO_ARCHIVIO } from './categorie.js';
import { scalaDaInviare } from '../../core/fasi-urbanizzazioni.js';
import { eUrbanizzazione } from '../../core/anagrafica.js';
import { versioneApp } from '../../core/versione.js';
import { spiegazioneStato } from '../../core/errori.js';
import { idDispositivo } from '../../core/dispositivo.js';
import { creaMotore, eGiaPresente } from '../../core/coda-invio.js';
import { preparaCaricamento, byteGiaCaricati, inviaBlocchi, completaCaricamento, bloccoValido } from './caricamento.js';

// Il motore della coda vive nella shell. Qui il modulo Foto non ha niente da
// aggiungere: nessuno storico, nessun id del server, nessuna migrazione.
const motore = creaMotore({
  coda,
  conservaUltime: () => impostazioniFoto().conservaUltime,
  inviaRecord: record => inviaSingola(record),
  async segnaInviato(record, risposta) {
    // «Era già in raccolta»: si scrive sul record perché la vista lo dica.
    // Chi ha premuto Rimanda senza correggere niente ha premuto proprio per
    // sapere questo, e un «Inviata» verde identico all'altro caso non gli
    // risponde.
    record.giaPresente = Boolean(risposta.giaPresente);
  },
});

export const { alCambiamento, avvia, riprova, fermoPerMemoria } = motore;
const notifica = motore.notifica;

// L'ora dello scatto del record. Le foto messe in coda prima della 0.29.0 il
// campo non ce l'hanno: lì c'è solo l'ora di accodamento, che è quella che si
// mandava — si usa quella, e `scattoStimato` dirà 'SI', che per quei record è
// esattamente la verità.
function quandoScattata(record) {
  return record.dataScatto || record.timestampDispositivo;
}

// Nome file di comodo: il flow lo IGNORA (lo compone lui), ma resta utile nei
// log e nelle diagnosi. Nomenclatura di gruppo, senza separatori.
export function componiNomeFile(record) {
  const compatto = String(quandoScattata(record)).replace(/[-:]/g, '').slice(0, 15).replace('T', '');
  const operatore = String(record.autore).replace(/\s+/g, '');
  const prefisso = record.genere === 'video' ? 'Video' : 'Foto';
  return `${prefisso}${record.commessa}${record.tipo}${compatto}${operatore}.${record.estensione || 'jpg'}`;
}

// I soli metadati, senza il contenuto: servono alle due fasi, dove i byte
// viaggiano per conto loro.
export function metadati(record, impostazioni, dispositivo = '', versione = '') {
  const corpo = corpoInvio(record, impostazioni, '', dispositivo, versione);
  delete corpo.contenutoBase64;
  corpo.byte = record.byte || (record.foto && record.foto.size) || 0;
  return corpo;
}

export function corpoInvio(record, impostazioni, contenutoBase64, dispositivo = '', versione = '') {
  return {
    token: impostazioni.token,
    // **Mai vuoto.** Dalla 0.37.0 la categoria non si sceglie più e vale
    // sempre `ARCHIVIO`, ma il campo resta nel contratto perché a valle ci
    // stanno appese due cose: il flow compone il NOME DEL FILE da qui, e lo
    // script archiviatore prende solo gli elementi con `Tipo = ARCHIVIO`. Un
    // invio con `tipo` vuoto atterrerebbe in raccolta e ci resterebbe per
    // sempre — nessun errore, nessun avviso, e nessuno che se ne accorga
    // finché non si cerca una foto che si credeva archiviata. Il ripiego
    // serve ai record accodati da una versione precedente che per qualunque
    // motivo non avessero il campo.
    tipo: record.tipo || TIPO_ARCHIVIO,
    commessa: record.commessa,
    // Fase di lavoro, dall'elenco chiuso della shell (core/fasi.js). Vuota
    // solo per le foto accodate prima della 0.31.0. Per un'urbanizzazione qui
    // c'è il LOTTO — `Lotto2` — che ne prende il posto: stesso campo, perché a
    // valle è sempre «la cartella sotto la commessa».
    fase: record.fase || '',
    // I tre livelli dell'archivio (dalla 0.36.0), codici senza spazi perché
    // diventano nomi di cartella. **`null` dove il livello non si applica, mai
    // stringa vuota:** una colonna con `''` somiglia a un dato e non lo è. Il
    // piano viaggia anche quando non è stato scelto — con l'unità lo ricava
    // l'app dalla mappa dell'anagrafica — perché a valle il percorso è
    // `[Fase]\[Piano]\[Unità]\` e il piano serve lo stesso.
    piano: record.piano || null,
    unita: record.unita || null,
    prospetto: record.prospetto || null,
    // La palazzina (dalla 0.39.0): il codice della scala come testo (`"4"`),
    // `null` fuori dalle commesse a corpi distinti. Mai stringa vuota, e
    // viaggia sempre, anche quando vale `null`: il prefisso `S` per la cartella
    // lo aggiunge il ricevente. Il ricevente alza l'anomalia «livello mancante»
    // per la palazzina solo da `versioneApp` 0.39.0 in su.
    // Dalla 0.64.0 sulle urbanizzazioni (SNU, BRU) `scala` porta la fase del
    // lotto: doppio uso spiegato in core/fasi-urbanizzazioni.js (scalaDaInviare).
    scala: scalaDaInviare(record, eUrbanizzazione(record.commessa)),
    // La fase dentro il lotto (dalla 0.64.0, decisione di Francesco del
    // 09/12/2026): solo sulle urbanizzazioni, dove `fase` è il lotto, ed è il
    // codice di core/fasi-urbanizzazioni.js (`Strade`). `null` altrove, mai
    // stringa vuota, e viaggia sempre, come `scala`. Il flow lo scrive nella
    // colonna `FaseLotto` se un giorno ci sarà; intanto la stessa fase viaggia
    // anche in `scala` (vedi sopra) e l'archiviatore mette la foto in
    // `<Lotto>\<Fase>\<AAAAMM>\`.
    faseLotto: record.faseLotto || null,
    operatore: record.autore,
    nota: record.nota || '',
    genere: record.genere || 'foto',
    estensione: record.estensione || 'jpg',
    mimeType: record.mime || 'image/jpeg',
    // Numero, non stringa: le colonne numeriche in raccolta rifiutano una
    // stringa vuota con «required to be of type Number», e la foto atterra
    // senza colonne. Dove il dato non c'è si manda null, mai ''.
    durataSecondi: Number(record.durata) || 0,
    idClient: record.id,
    // L'invio che questa foto corregge (dalla 0.46.0): l'idClient della foto
    // già mandata da cui è partito «Manda corretta», `null` per un invio
    // normale. Viaggia sempre, come `scala`. Il flow lo scrive nella colonna
    // `CorreggeIdClient`; l'archiviatore, se l'impronta è la stessa e il
    // dispositivo pure, sposta il file nella cartella nuova.
    correggeIdClient: record.correggeIdClient || null,
    // Titolare della sequenza: raggrupparla per «operatore», che è testo
    // libero, la spezzerebbe a ogni grafia diversa del nome.
    idDispositivo: dispositivo,
    progressivo: Number.isFinite(record.progressivo) ? record.progressivo : null,
    dataScatto: quandoScattata(record),
    // 'SI' quando l'ora dello scatto non si è potuta leggere e quella mandata è
    // l'ora di accodamento: chi legge la raccolta deve poter distinguere una
    // misura da un ripiego, invece di scoprirlo confrontando i file mesi dopo.
    scattoStimato: record.scattoStimato === 'NO' ? 'NO' : 'SI',
    versioneApp: versione,
    nomeFile: componiNomeFile(record),
    contenutoBase64,
  };
}

async function inviaSingola(record) {
  const impostazioni = impostazioniFoto();
  // Dalla 0.58.0 la strada la sceglie la shell (core/ponte.js): il ponte delle
  // funzioni se il dispositivo lo conosce, altrimenti il flow diretto come prima.
  // Le due fasi passano dal ponte solo per preparare e completare (pochi byte):
  // i blocchi vanno dal telefono all'indirizzo di caricamento, come prima.
  const canale = creaCanale('foto', impostazioni, { normalizza: normalizzaEndpoint, alPonteRiuscito: dimenticaFlowFoto });
  if (!canale) {
    throw new Error('Endpoint non configurato: apri le impostazioni del modulo Foto');
  }
  // Sopra la soglia dell'invio in una richiesta si passa alle due fasi, se
  // sono state attivate: sotto non ha senso, aggiungerebbe due giri di rete.
  const soglia = impostazioni.limiteMB * 1048576;
  if (impostazioni.dueFasi && (record.byte || 0) > soglia) {
    return inviaInDueFasi(record, impostazioni, canale.manda);
  }
  const contenutoBase64 = await blobInBase64(record.foto);
  const dispositivo = await idDispositivo();
  const versione = await versioneApp();
  const risposta = await canale.manda(corpoInvio(record, impostazioni, contenutoBase64, dispositivo, versione));
  if (!risposta.ok) {
    throw new Error(`Errore del server: ${risposta.status}${spiegazioneStato(risposta.status)}`);
  }
  return { id: '', giaPresente: await eGiaPresente(risposta) };
}

// Caricamento in due fasi. Ogni passo riuscito viene scritto sul record:
// un'interruzione riprende da dove era, invece di rimandare tutto il video.
// `manda` è il canale (ponte o flow) per i due passi col flow.
async function inviaInDueFasi(record, impostazioni, manda) {
  const versione = await versioneApp();
  const corpo = metadati(record, impostazioni, await idDispositivo(), versione);

  if (!record.byteCaricati) {
    let url = record.urlCaricamento;
    let blocco = bloccoValido(impostazioni.bloccoMB * 1048576);
    let daByte = 0;
    // Sessione già aperta da un tentativo precedente: si chiede al server
    // quanto ha davvero, invece di fidarsi del nostro conteggio — l'ultimo
    // blocco può essere partito e non arrivato. Se il server non la
    // riconosce più (scaduta, cancellata) si riparte dalla fase 1.
    if (url) {
      const giaCaricati = await byteGiaCaricati(url);
      if (giaCaricati === null) {
        url = '';
        record.urlCaricamento = '';
        record.byteInviati = 0;
        await coda.aggiorna(record);
      } else {
        daByte = Math.min(giaCaricati, record.byte || 0);
      }
    }
    if (!url) {
      const preparazione = await preparaCaricamento(manda, corpo);
      // Il flow non sa fare le due fasi: si torna all'invio in una richiesta,
      // che per un file di questa taglia probabilmente verrà rifiutato — ma
      // con un errore chiaro, non con un silenzio.
      if (preparazione.modo !== 'sessione') {
        throw new Error('Il flow non offre il caricamento a blocchi: spegni le due fasi o riducili di peso');
      }
      url = preparazione.urlCaricamento;
      blocco = preparazione.dimensioneBlocco;
      record.urlCaricamento = url;
      record.byteInviati = 0;
      daByte = 0;
      await coda.aggiorna(record);
    }
    // L'indirizzo della sessione NON si butta se un blocco fallisce: è quello
    // che permette al tentativo successivo di riprendere da dove era, invece
    // di rimandare decine di megabyte già arrivati. A buttarlo ci pensa il
    // controllo qui sopra, quando è il server a non riconoscerlo più.
    await inviaBlocchi(url, record.foto, blocco, daByte, async inviati => {
      record.byteInviati = inviati;
      await coda.aggiorna(record);
      notifica();
    });
    record.byteCaricati = true;
    await coda.aggiorna(record);
  }

  // Fase 3: i byte ci sono, mancano le colonne. Se questo passo fallisce, al
  // retry si rifà SOLO questo: byteCaricati resta vero.
  await completaCaricamento(manda, corpo);
  return { id: '' };
}

function blobInBase64(blob) {
  return new Promise((risolvi, rifiuta) => {
    const lettore = new FileReader();
    lettore.onload = () => risolvi(String(lettore.result).split(',')[1] || '');
    lettore.onerror = () => rifiuta(new Error('Lettura della foto non riuscita'));
    lettore.readAsDataURL(blob);
  });
}
