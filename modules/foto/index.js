// Modulo Foto: foto di cantiere verso l'archivio di commessa.
// Capture-only come Bolle: raccoglie e invia, non legge nulla del contenuto.
//
// Dal 29/09/2026 non c'è più niente da scegliere sul TIPO di foto: la
// distinzione Avanzamento / Archivio è stata tolta da Francesco — tutto
// quello che parte da qui va in archivio, e per le urgenze si usa WhatsApp.
// Ogni immagine parte quindi a risoluzione originale, e il campo `tipo` del
// payload vale sempre `ARCHIVIO` (vedi `categorie.js`: si è tolta la scelta,
// non il campo).
import { impostazioniApp, scappaHtml, vistaSenzaFirma } from '../../core/impostazioni.js';
import { moduloAcceso, amministra } from '../../core/accesso.js';
import { fotocameraDisponibile, apriFotocamera, haFotocamera } from '../../core/fotocamera.js';
import { tipoDispositivo } from '../../core/accesso.js';
import { naviga } from '../../core/router.js';
import { messaggioSalvataggio, memoriaPiena, righeAvvisoRitardo, fraseMemoriaDi, mostraMemoriaInvio, fraseMancanti } from '../../core/errori.js';
import { rigaErrore } from '../../core/riga-errore.js';
import { daPc } from '../../core/schermo.js';
import { assicuraStileFoto, apriVisore, pianoAParole } from '../../core/foto-vista.js';
import { fotoServerDisponibile } from '../../core/foto-server.js';
import { aggiorna as aggiornaRiunione, puoSegnare, RIGA_MASSIMA } from '../../core/riunione-servizio.js';
import { elementiInRitardo, CONTROLLO_RITARDO_MS, paroleInCoda } from '../../core/coda-invio.js';
import { timestampDispositivo } from '../../core/orario.js';
import { dataScattoDaFoto, spiegazioneMotivo } from '../../core/exif.js';
import { fileInMemoria, eLetturaNegata, descriviLettura } from '../../core/byte.js';
import { CANTIERI, etichettaCantiere } from '../../core/cantieri.js';
import {
  sincronizzaLivelli, campiLivelli, etichettaFaseOLotto, eUrbanizzazione, VERSIONE_ANAGRAFICA, azzeraFase,
  etichettaScala, codicePartiComuni, corpiDistinti, codiceTutti, tutti,
  pianiDi, unitaDi, livelliDiFase,
} from '../../core/anagrafica.js';
import {
  campoFaseLotto, sincronizzaFaseLotto, azzeraFaseLotto, etichettaFaseUrbanizzazione,
} from '../../core/fasi-urbanizzazioni.js';
import { TIPO_ARCHIVIO, etichettaCategoria } from './categorie.js';
import { preparaImmagine, creaAnteprima, creaAnteprimaHeic, formatoFoto } from './immagini.js';
import { eVideo, estensioneDi, anteprimaVideo, durataLeggibile } from './video.js';
import { impostazioniFoto } from './impostazioni.js';
import { oraNellaRiga } from '../../core/orario.js';
import { aspettaConfermaInvio, controllaConfermaInvio } from '../../core/conferma.js';
import { modoCollegato } from '../../core/ponte.js';
import * as coda from './coda.js';
import * as invio from './invio.js';
import * as segni from './segni.js';
import { assicuraStileIdentita } from '../../core/registrazione.js';
import { leggiInviiDalServer, storicoServerDisponibile, msDa, mettiComandoCaso } from '../../core/storico-server.js';
import { vistaImpostazioniFoto } from './vista-impostazioni.js';
import { vistaConfigura, vistaCondividi, configurazione } from './configurazione.js';
import { vistaUltime, pulsanteUltime, indirizzoUltime, ROTTA_ULTIME } from './ultime.js';

// Le classi sono quelle del design system in core/ui.css, le stesse del
// modulo Bolle. Vanno tenute allineate a quel foglio: `badge-attesa` e
// `badge-ok`, usate qui prima, non esistevano, e lo stato «Inviata» usciva
// senza colore — chi collaudava non aveva conferma visiva che la foto fosse
// arrivata, mentre l'errore si vedeva perché la sua classe c'era.
const ETICHETTE_STATO = {
  in_coda: { get testo() { return paroleInCoda(); }, classe: 'badge-coda' },
  invio: { testo: 'Invio in corso', classe: 'badge-invio' },
  inviata: { testo: 'Inviata', classe: 'badge-inviata' },
  errore: { testo: 'Errore', classe: 'badge-errore' },
};

let radice = null;

// Gli id delle foto che c'erano quando si è premuto Invia ed è mancata la memoria: il riquadro di avviso dice quante sono
// partite e quante no, finché ce n'è una ferma o non si preme di nuovo.
let premuteAMemoriaPiena = [];
let urlAperti = [];

// I livelli scelti (o derivati) all'ultimo ridisegno: `invia()` li prende da
// qui invece di rileggere i menù, così il valore che parte è esattamente
// quello su cui il ridisegno ha deciso di sbloccare il pulsante.
let livelliCorrenti = { piano: null, unita: null, prospetto: null, scala: null, mancanti: [] };
// La fase dentro il lotto delle urbanizzazioni (dalla 0.64.0).
let faseLottoCorrente = { faseLotto: null, mancante: false };

// Dalla 0.73.0 (Designer, n. 40): cantiere, fase, posto e nota restano finché ci sono foto in
// bozza, anche se la pagina si ricostruisce (si esce e si rientra nel modulo). Si svuotano
// dopo l'invio o quando si toglie l'ultima foto in bozza. In memoria: niente sul telefono.
let scelteInBozza = null;
let scelteDaRipristinare = null;

// I file scelti dalla galleria che NON hanno l'ora dello scatto: restano qui,
// fuori dalla coda, finché l'operatore non decide. Sono quasi sempre copie
// ridotte — Google Foto dopo «Libera spazio», WhatsApp — e il 17/09/2026 cinque
// di queste sono finite in archivio con l'ora dell'invio al posto dell'ora
// dello scatto: se scatto e invio cadono in due mesi diversi la foto va nella
// cartella del mese sbagliato, e non lo segnala nessuno.
//
// Non sono in coda di proposito: un file scelto dalla galleria è ancora nella
// galleria, quindi qui non si perde niente — mentre accodarlo in silenzio
// significherebbe archiviare un'ora falsa. Le foto SCATTATE dall'app non
// passano mai da qui: quelle l'ora ce l'hanno.
//
// **Dalla 0.37.4 la lista tiene anche i file che non si sono potuti LEGGERE**,
// che sono un'altra cosa e vanno detti in un altro modo: lì la foto è a posto
// e l'ora ce l'ha, è il telefono che non ha lasciato leggere i byte. Ogni
// voce porta quindi il suo `gruppo`, e a video ogni gruppo ha la SUA frase in
// testa — non una frase comune, che per tre casi su quattro sarebbe falsa.
//
// **Dal 29/12/2026 la lista non vive più solo qui**: ogni voce sta anche nel
// database del telefono (`conservaDaParte` in coda.js), e alla riapertura
// dell'app si ritrova nel suo riquadro. Dei file mai letti non c'è niente da
// conservare: se ne tiene la riga, che alla riapertura dice quanti sono.
let senzaData = [];

// Gli id delle foto messe da parte prima di una chiusura e non rimaste: la
// lettura negata, o la memoria piena quando si è provato a conservarle.
let nonRimaste = [];

// Una volta per apertura dell'app: dopo, la lista in memoria è quella buona.
let ritrovo = null;
function ritrovaDaParte() {
  if (!ritrovo) {
    ritrovo = coda.elencaDaParte().then(righe => {
      for (const { chiave, ...voce } of righe) {
        // Già in memoria: capita solo se la prima lettura era fallita.
        if (senzaData.some(altra => altra.id === voce.id)) continue;
        // Un gruppo che questa versione non conosce vale `copia`, il ripiego
        // prudente di `gruppoDiMotivo`.
        const gruppo = GRUPPI[voce.gruppo] ? voce.gruppo : 'copia';
        if (voce.file) senzaData.push({ ...voce, gruppo, conservata: true });
        else nonRimaste.push(voce.id);
      }
    }).catch(() => { ritrovo = null; });
  }
  return ritrovo;
}

let ultimoOrdine = 0;

// Mette da parte una foto e la conserva. `prima` è la voce che era già da
// parte e ci torna: tiene il suo id, e se la sua copia è già nel database
// quella copia resta com'è — un secondo tentativo andato male non deve
// sostituire dei byte buoni con una riga vuota.
async function mettiDaParte(nuova, prima) {
  ultimoOrdine = Math.max(ultimoOrdine + 1, Date.now());
  const voce = { id: crypto.randomUUID(), ordine: ultimoOrdine, conservata: false, ...prima, ...nuova };
  if (!voce.conservata) {
    const { id, ordine, gruppo, provenienza, motivo, dettaglio } = voce;
    const esito = await coda.conservaDaParte({
      id, ordine, gruppo, provenienza, motivo, dettaglio,
      file: gruppo === 'lettura' ? null : voce.file,
    });
    voce.conservata = esito.conservata;
    voce.ricordata = esito.ricordata;
  }
  senzaData.push(voce);
}

// Le voci scelte escono dalla lista subito e dal database appena si può. Se
// l'app si chiude prima, alla riapertura si rivedono: mai il contrario.
function scartaDaParte(quali) {
  const via = senzaData.filter(quali);
  senzaData = senzaData.filter(voce => !quali(voce));
  coda.togliDaParte(via.map(voce => voce.id)).catch(() => {});
}

// Le due frasi in più, solo quando serve: adesso, se una foto da parte non si è
// potuta conservare; alla riapertura, quante non sono rimaste.
function avvisiNonConservate() {
  // Di una lettura negata si dice solo se non è rimasta nemmeno la riga: il suo
  // riquadro chiede già di sceglierla di nuovo.
  const aRischio = senzaData.filter(voce => !voce.conservata && (voce.gruppo !== 'lettura' || !voce.ricordata));
  const n = aRischio.length;
  const perse = nonRimaste.length;
  return (n === 0 ? '' : `
      <div class="avviso avviso-attenzione senza-data" id="da-parte-non-salvate">
        <p>${n === 1
          ? 'Una foto messa da parte non è stata salvata sul telefono: se l’app si chiude va scelta di nuovo.'
          : `${n} foto messe da parte non sono state salvate sul telefono: se l’app si chiude vanno scelte di nuovo.`}</p>
      </div>`)
    + (perse === 0 ? '' : `
      <div class="avviso avviso-attenzione senza-data" id="da-parte-non-rimaste">
        <p><strong>${perse === 1
          ? '1 foto messa da parte non è rimasta sul telefono e non è partita: sceglila di nuovo.'
          : `${perse} foto messe da parte non sono rimaste sul telefono e non sono partite: sceglile di nuovo.`}</strong></p>
        <div class="azioni-alternative"><button id="da-parte-capito" class="btn btn-secondario btn-minore" type="button">Ho capito</button></div>
      </div>`);
}

// I casi, raggruppati per quello che l'operatore deve FARE. La frase in testa
// è quella del gruppo; le righe di diagnosi restano una per file.
//
// `mandabile: false` sul gruppo della lettura: «Aggiungi comunque» là sarebbe
// un danno, perché manderebbe la foto con un'ora stimata mentre quella vera
// sta dentro il file, a due tentativi di distanza.
const GRUPPI = {
  lettura: {
    mandabile: false,
    titolo: una => una
      ? 'Il telefono non ha lasciato leggere questa foto all’app.'
      : 'Il telefono non ha lasciato leggere queste foto all’app.',
    seguito: una => una
      ? 'La foto è a posto: riprova a sceglierla, oppure usa <strong>Fotografa</strong>.'
      : 'Le foto sono a posto: riprova a sceglierle, oppure usa <strong>Fotografa</strong>.',
    spiegazione: () => 'Succede quando il riferimento al file scade fra una lettura e l’altra: '
      + 'l’app ha già riprovato da sola, senza riuscirci. Non è un problema della foto, '
      + 'e l’ora dello scatto dentro il file c’è: per questo non si manda «comunque».',
  },
  copia: {
    mandabile: true,
    titolo: una => una ? 'Questa foto non ha la data di scatto.' : 'Queste foto non hanno la data di scatto.',
    // Dalla 0.73.0 (Designer, 19/12/2026, n. 64): una riga sola, e i due comandi sotto.
    seguito: una => `Scegli ${una ? 'l’originale' : 'gli originali'} dall’album <strong>Fotocamera</strong>.`,
    spiegazione: una => `${una ? 'È' : 'Sono'} quasi certamente ${una ? 'una copia ridotta' : 'copie ridotte'} `
      + '(Google Foto, WhatsApp): nel file non c’è nessun dato della fotocamera.',
  },
  // HEIC (dalla 0.42.0): l'HEIC si legge, e se l'ora non esce la causa è nel
  // file — senza dati della fotocamera, incompleto, o scritto in un modo che
  // l'app non conosce. Le frasi di `copia` («quasi certamente una copia
  // ridotta», «lì la data c'è») qui sarebbero false: un HEIC integro con
  // l'Exif dove l'app non lo cerca È l'originale.
  heic: {
    mandabile: true,
    titolo: una => una
      ? 'Di questa foto HEIC l’app non è riuscita a leggere l’ora dello scatto.'
      : 'Di queste foto HEIC l’app non è riuscita a leggere l’ora dello scatto.',
    seguito: una => `Se ${una ? 'è una copia modificata' : 'sono copie modificate'}, cerca `
      + `${una ? 'l’originale' : 'gli originali'} nell’album <strong>Fotocamera</strong>; `
      + `altrimenti ${una ? 'mandala' : 'mandale'} lo stesso.`,
    spiegazione: una => `La riga sotto dice il caso. Se ${una ? 'la mandi' : 'le mandi'} comunque, `
      + `${una ? 'parte' : 'partono'} coi byte del telefono, ma con l’ora dichiarata stimata.`,
  },
  formato: {
    mandabile: true,
    titolo: una => una ? 'Questo file non è una foto JPEG.' : 'Questi file non sono foto JPEG.',
    seguito: una => `Cerca ${una ? 'l’originale' : 'gli originali'} nell’album <strong>Fotocamera</strong>, oppure usa <strong>Fotografa</strong>.`,
    spiegazione: () => 'Da un PNG o da un formato che non riconosce l’app non sa leggere l’ora dello scatto. '
      + 'La foto si può mandare lo stesso — viene convertita in JPEG — ma con l’ora stimata.',
  },
  senzaOra: {
    mandabile: true,
    titolo: una => una
      ? 'Di questa foto ci sono i dati della fotocamera, ma non l’ora dello scatto.'
      : 'Di queste foto ci sono i dati della fotocamera, ma non l’ora dello scatto.',
    seguito: una => `Cerca ${una ? 'l’originale' : 'gli originali'} nell’album <strong>Fotocamera</strong>: lì l’ora di solito c’è.`,
    spiegazione: () => 'Capita su una foto ritagliata o ri-salvata: il programma che l’ha riscritta '
      + 'ha tenuto marca e modello e ha perso l’ora.',
  },
  orologio: {
    mandabile: true,
    titolo: una => una
      ? 'L’orologio del telefono non era impostato quando questa foto è stata scattata.'
      : 'L’orologio del telefono non era impostato quando queste foto sono state scattate.',
    seguito: () => 'L’ora scritta nel file non è credibile, quindi non si usa.',
    spiegazione: una => `Se ${una ? 'la mandi' : 'le mandi'} comunque, in archivio `
      + `${una ? 'va' : 'vanno'} con la data del file e dichiarata stimata.`,
  },
};

// Dal motivo tecnico al gruppo. La corrispondenza si fa sul PREFISSO, come in
// `spiegazioneMotivo`: quattro motivi portano in coda il valore che hanno
// letto, e quel valore serve nella riga di diagnosi.
// Una riga per file: nome, peso, tipo DICHIARATO dal selettore, il motivo in
// italiano e quello tecnico. Sono i fatti che da uno screenshot non si
// indovinano, e che decidono quale dei tredici casi è.
function rigaPerche(voce) {
  const tipo = voce.file.type || 'tipo non dichiarato';
  return `<li><strong>${scappaHtml(voce.file.name || 'file')}</strong>
    <span class="tenue">— ${pesoLeggibile(voce.file.size)}, ${scappaHtml(tipo)}</span><br>
    ${scappaHtml(spiegazioneMotivo(voce.motivo))}
    <span class="tenue">(${scappaHtml(voce.motivo || 'motivo non registrato')}${
      voce.dettaglio ? ` · ${scappaHtml(voce.dettaglio)}` : ''})</span></li>`;
}

// Esportata per il collaudo: il controllo che conta è che un motivo di
// LETTURA non finisca in un gruppo mandabile — sarebbe il difetto del
// 30/09/2026 rimesso dentro, con «Aggiungi comunque» sopra una foto che l'ora
// ce l'ha. Un motivo nuovo che non si riconosce cade in `copia`, che è il
// ripiego prudente: dice «manca la data» e lascia mandare.
export function gruppoDiMotivo(motivo) {
  const testo = String(motivo || '');
  if (testo.startsWith('i byte del file non si sono potuti leggere')
    || testo.startsWith('lettura dei byte non riuscita')
    || testo.startsWith('file non leggibile')) return 'lettura';
  if (testo.startsWith('non è un JPEG')) return 'formato';
  if (testo.startsWith('HEIC senza blocco Exif') || testo.startsWith('Exif dell’HEIC fuori dal file')
    || testo.startsWith('struttura HEIC non leggibile')) return 'heic';
  if (testo.startsWith('EXIF presente ma senza') || testo.startsWith('DateTimeOriginal')) return 'senzaOra';
  if (testo.startsWith('data assurda') || testo.startsWith('data nel futuro')) return 'orologio';
  // Restano «nessun blocco EXIF» e la lettura EXIF finita male su byte
  // arrivati: in tutti e due i casi nel file non c'è niente da leggere, e la
  // via d'uscita è la stessa. (I tre casi dell'HEIC hanno il loro gruppo, qui
  // sopra, dalla 0.42.0.)
  return 'copia';
}

// L'id della foto inviata che si sta rimandando, o stringa vuota. Il riquadro
// sta FUORI dalla lista della coda e si ricostruisce solo quando cambia questo
// valore: dentro la lista, che si ridisegna a ogni cambio di stato di un
// invio, le correzioni appena scritte verrebbero cancellate a metà.
let rimandoAperto = '';

function assicuraStile() {
  if (document.getElementById('stile-foto')) return;
  const link = document.createElement('link');
  link.id = 'stile-foto';
  link.rel = 'stylesheet';
  link.href = './modules/foto/foto.css';
  document.head.appendChild(link);
  // La casella «Per la riunione» è quella della registrazione e del gestionale.
  assicuraStileIdentita();
}

function urlFoto(blob) {
  const url = URL.createObjectURL(blob);
  urlAperti.push(url);
  return url;
}

function revocaUrl() {
  for (const url of urlAperti) URL.revokeObjectURL(url);
  urlAperti = [];
}

// Un HEIC che il browser non sa disegnare (dalla 0.42.0). Al posto di
// `<img src=foto>`, che sarebbe un'immagine rotta, un riquadro che la fa
// riconoscere: il formato, il nome del file e l'ora dello scatto — il peso lo
// dice già il marchio in basso. Sul modello del riquadro del video.
function eHeicSenzaAnteprima(r) {
  return !r.anteprima && r.genere !== 'video' && /^hei[cf]$/.test(String(r.estensione || ''));
}

// L'ora dello scatto come si legge: «17/11/2026 11:03:03», con «(stimata)» se
// non è misurata.
function quandoHeic(r) {
  const d = String(r.dataScatto || '');
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(d)
    ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)} ${d.slice(11, 19)}${r.scattoStimato === 'NO' ? '' : ' (stimata)'}`
    : 'ora non letta';
}

function riquadroHeic(r) {
  return `<span class="foto-senza-anteprima foto-heic">
      <strong>${scappaHtml(String(r.estensione).toUpperCase())}</strong>
      <span class="foto-heic-nome">${scappaHtml(r.nome || 'foto')}</span>
      <span>${scappaHtml(quandoHeic(r))}</span>
    </span>`;
}

// Nella coda la miniatura è di 56 px e porta solo il formato: nome e ora dello
// scatto vanno nella riga, perché due HEIC inviati si distinguano senza aprirli.
function rigaHeic(r) {
  return eHeicSenzaAnteprima(r)
    ? `<div class="tenue foto-heic-riga">${scappaHtml(r.nome || 'foto')} &middot; scatto ${scappaHtml(quandoHeic(r))}</div>`
    : '';
}

// Il comando sta in fondo allo schermo, il messaggio in cima alla scheda: se
// non lo si porta sotto gli occhi, chi preme vede l'app non fare niente.
function portaInVista(elemento) {
  if (elemento && typeof elemento.scrollIntoView === 'function') {
    elemento.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

// I livelli sulla riga della coda: sono il percorso in cui la foto finirà sul
// server, e leggerli è il solo modo che ha l'operatore di accorgersi di un
// piano sbagliato prima che l'archivio se lo porti dietro.
function scritturaLivelli(record) {
  // A TN1 un livello «Tutti» con la palazzina vuota è «Tutti i lotti».
  const tuttiILotti = !record.scala && corpiDistinti(record.commessa)
    && [record.piano, record.unita, record.prospetto].includes(codiceTutti());
  // «Tutti» si legge con l'etichetta del suo livello, non col codice: «Tutti i piani»,
  // «Tutti gli alloggi», «Tutti i prospetti».
  const voce = (valore, etichetta) => (valore && valore === codiceTutti() && tutti() ? tutti()[etichetta] : valore);
  const pezzi = [record.scala ? etichettaScala(record.scala) : (tuttiILotti ? tutti().etichettaScala : ''),
    voce(record.piano, 'etichettaPiano'), voce(record.unita, 'etichettaUnita'), voce(record.prospetto, 'etichettaProspetto')].filter(Boolean);
  return pezzi.length > 0 ? ` \u00b7 ${pezzi.join(' \u00b7 ')}` : '';
}

function pesoLeggibile(byte) {
  if (!byte) return '';
  return byte >= 1048576 ? `${(byte / 1048576).toFixed(1)} MB` : `${Math.round(byte / 1024)} KB`;
}

async function vista(el) {
  if (!impostazioniApp.autore) {
    naviga('#/benvenuto', true);
    return;
  }
  // Dalla 0.55.0: un dispositivo impostato come «Riunione» non firma foto.
  if (!impostazioniApp.firma) {
    vistaSenzaFirma(el, 'foto');
    return;
  }
  assicuraStile();
  radice = el;

  // Il cantiere non si preseleziona (dalla 0.38.0): si parte sempre da
  // «— scegli il cantiere —». Il perché è scritto nel modulo Bolle.
  const opzioniCommessa = '<option value="" selected>— scegli il cantiere —</option>'
    + CANTIERI.map(c => `<option value="${scappaHtml(c.codice)}">${scappaHtml(c.etichetta)}</option>`).join('');

  // In cima, solo quando c'è un problema (dalla 0.41.0): il perché è scritto
  // nel modulo Bolle. I conti del giorno stanno nella scheda «Oggi».
  el.innerHTML = `
    <button id="foto-avviso" class="avviso avviso-attenzione avviso-ritardo nascosto" type="button" aria-live="polite"></button>
    <section class="scheda">
      <div class="campo">
        <label for="commessa">Cantiere</label>
        <select id="commessa" required>${opzioniCommessa}</select>
      </div>
      <!-- Fase (o lotto), piano, unità e prospetto: il blocco sta nella shell,
           perché è lo stesso del modulo Bolle e perché gli id sono un
           contratto con la funzione che li accende e li spegne secondo
           l'anagrafica. -->
      ${campiLivelli()}
      ${campoFaseLotto()}
      <div class="azioni-alternative">
        <label class="btn btn-secondario btn-minore" for="input-video">&#127909; Registra un video</label>
        <label class="btn btn-secondario btn-minore" for="input-galleria">&#128194; ${tipoDispositivo() === 'pc' ? 'Scegli un file' : 'Scegli dalla galleria'}</label>
      </div>
      <input id="input-camera" class="nascosto" type="file" accept="image/*" capture="environment">
      <input id="input-video" class="nascosto" type="file" accept="video/*" capture="environment">
      <input id="input-galleria" class="nascosto" type="file" accept="image/*,video/*" multiple>
      <div id="avviso-foto"></div>
      <div id="avviso-senza-data"></div>
      <div id="anteprime" class="foto-anteprime"></div>
      <div class="campo" id="campo-nota">
        <label for="nota">Nota</label>
        <input id="nota" type="text" maxlength="255" placeholder="Facoltativa">
        <p class="aiuto tenue">Vale per tutte le foto di questo invio.</p>
      </div>
      <!-- «Per la riunione» (29/12/2026): vale per tutte le foto dell'invio; i video no. Si
           vede solo col servizio acceso (core/riunione-servizio.js). -->
      <div class="riu-segno nascosto" id="riu-segno">
        <label class="g-interruttore" for="riu-si"><input type="checkbox" id="riu-si"><span class="g-nome">Per la riunione</span></label>
        <div class="campo nascosto" id="riu-campo">
          <label for="riu-riga">Cosa guardare</label>
          <input id="riu-riga" type="text" maxlength="${RIGA_MASSIMA}" placeholder="Facoltativo" autocomplete="off">
        </div>
      </div>
    </section>
    <!-- Scheda «Oggi» (rinnovo 0.62.0, P5), come in Bolle: i conti del giorno
         nella testata, una riga per invio, poi le pagine del modulo. -->
    <section id="sezione-coda" class="scheda scheda-oggi">
      <div class="oggi-testa">
        <h2>Oggi</h2>
        <p id="foto-contatori" class="foto-contatori oggi-conti"></p>
      </div>
      <div id="coda-azioni"></div>
      <p id="frase-dal-server" class="tenue foto-frase-server"></p>
      <ul id="lista-coda" class="foto-coda"></ul>
      <div id="riquadro-rimando"></div>
      <!-- F6 (Designer, 09/12 01:41): niente «Ricarica dal server» nella scheda;
           la rilettura automatica all'apertura resta. Il comando a mano torna
           nella pagina «Foto inviate» della 0.63.0. -->
      <nav class="oggi-righe foto-ultime" aria-label="Altre pagine del modulo Foto">
        ${pulsanteUltime()}
        <a class="riga-vai" href="#/foto/impostazioni"><span class="riga-vai-segno" aria-hidden="true">&#9881;&#65039;</span>Impostazioni del modulo Foto</a>
      </nav>
    </section>
    <div class="spazio-barra" aria-hidden="true"></div>
    <div class="barra-comandi">
      <div id="avviso-invio" class="barra-avviso"></div>
      ${fotocameraDisponibile()
        ? '<button id="apri-fotocamera" class="btn btn-primario" type="button">&#128247; Fotografa</button>'
        : '<label class="btn btn-primario" for="input-camera">&#128247; Fotografa</label>'}
      <button id="invia" class="btn btn-successo" disabled>Invia</button>
    </div>
  `;

  el.querySelector('#commessa').addEventListener('change', () => { ridisegna(); });
  el.querySelector('#fase').addEventListener('change', () => { ridisegna(); });
  el.querySelector('#fase-lotto').addEventListener('change', () => { ridisegna(); });
  for (const id of ['#piano', '#unita', '#scala', '#prospetto']) {
    el.querySelector(id).addEventListener('change', () => { ridisegna(); });
  }
  const pulsanteScatto = el.querySelector('#apri-fotocamera');
  if (pulsanteScatto) pulsanteScatto.addEventListener('click', apriScatto);
  // B8 (Designer, 09/12/2026 08:24, corregge le 23:38): da PC solo «Fotografa»,
  // quando il PC ha una fotocamera, più «Scegli un file»; «Usa la fotocamera»
  // c'è solo al telefono. Senza fotocamera sparisce anche «Fotografa».
  if (tipoDispositivo() === 'pc') {
    haFotocamera().then(si => {
      const scatto = el.querySelector('#apri-fotocamera, label.btn-primario[for="input-camera"]');
      if (scatto && !si) scatto.classList.add('nascosto');
    });
  }
  el.querySelector('#input-camera').addEventListener('change', gestisciFile);
  el.querySelector('#input-video').addEventListener('change', gestisciFile);
  el.querySelector('#input-galleria').addEventListener('change', gestisciFile);
  el.querySelector('#invia').addEventListener('click', invia);
  el.querySelector('#riu-si').addEventListener('change', evento => {
    ridisegna();
    if (evento.target.checked) el.querySelector('#riu-riga').focus();
  });
  el.querySelector('#riu-riga').addEventListener('input', () => {
    if (scelteInBozza) scelteInBozza.segno = segnoScelto();
  });
  el.querySelector('#lista-coda').addEventListener('click', toccaSegno);
  el.querySelector('#lista-coda').addEventListener('input', evento => {
    if (segnoAperto && evento.target.id === 'riu-oggi-riga') segnoAperto.testo = evento.target.value;
  });
  // 4A (0.66.7): toccando il motivo si va al primo campo che manca.
  el.querySelector('#avviso-invio').addEventListener('click', evento => {
    const motivo = evento.target.closest('[data-va]');
    if (motivo) vaiAlCampo(motivo.dataset.va);
  });
  el.querySelector('#foto-avviso').addEventListener('click', () => {
    el.querySelector('#sezione-coda').scrollIntoView({ block: 'start', behavior: 'smooth' });
  });

  scelteDaRipristinare = scelteInBozza;
  await ritrovaDaParte();
  await ridisegna();
  if (nonRimaste.length > 0 && radice === el) portaInVista(el.querySelector('#avviso-senza-data'));
  avviaControlloRitardo();
  // Nessuna foto inviata sul telefono: si prova a rileggerle dal server, da
  // sole, una volta per apertura dell'app (dalla 0.46.0).
  if (!rilettoDaSolo && storicoServerDisponibile() && navigator.onLine) {
    const inviate = (await coda.elenca()).filter(r => r.stato === 'inviata');
    if (inviate.length === 0 && radice === el) {
      rilettoDaSolo = true;
      await ricaricaDalServer(el);
    }
  }
  invio.avvia();
  aggiornaRiunione();
}

// ---------------------------------------------------------------------------
// «Per la riunione»: prima dell'invio una casella, dopo una riga sotto ogni foto di «Oggi».
// La coda del segno è in segni.js.
// ---------------------------------------------------------------------------

// La casella com'è adesso: { riga } se è accesa, `null` se è spenta o non c'è.
function segnoScelto() {
  const riquadro = radice.querySelector('#riu-segno');
  if (riquadro.classList.contains('nascosto') || !radice.querySelector('#riu-si').checked) return null;
  return { riga: radice.querySelector('#riu-riga').value };
}

function mettiSegno(segno) {
  radice.querySelector('#riu-si').checked = Boolean(segno);
  radice.querySelector('#riu-riga').value = segno ? segno.riga : '';
}

function disegnaSegno(bozze) {
  const soloVideo = bozze.length > 0 && bozze.every(r => r.genere === 'video');
  radice.querySelector('#riu-segno').classList.toggle('nascosto', !puoSegnare() || soloVideo);
  radice.querySelector('#riu-campo').classList.toggle('nascosto', !radice.querySelector('#riu-si').checked);
}

// Il campo aperto in «Oggi», { idFoto, testo, errore? }: sta qui perché la lista si ridisegna a ogni
// cambio di stato di un invio, e ciò che si sta scrivendo non si deve perdere.
let segnoAperto = null;
let segniLetti = new Map();

async function toccaSegno(evento) {
  const pulsante = evento.target.closest('[data-segno]');
  if (!pulsante) return;
  const { id, commessa } = pulsante.closest('.riu-oggi').dataset;
  const testo = segnoAperto ? segnoAperto.testo : '';
  segnoAperto = await segni.tocca(pulsante.dataset.segno, {
    idFoto: id, commessa, stato: segni.statoSegno(id, segniLetti.get(id)), testo,
  });
  await ridisegna();
  const campo = segnoAperto && radice.querySelector('#riu-oggi-riga');
  if (campo) campo.focus();
}

function rigaSegno(r) {
  if (!puoSegnare() || r.genere === 'video') return '';
  const stato = segni.statoSegno(r.id, segniLetti.get(r.id));
  const dati = `data-id="${scappaHtml(r.id)}" data-commessa="${scappaHtml(r.commessa)}"`;
  if (segnoAperto && segnoAperto.idFoto === r.id) {
    const { campo, comandi } = segni.campoSegno({
      id: 'riu-oggi-riga', testo: segnoAperto.testo, errore: segnoAperto.errore, nuovo: !stato.segnata,
      classi: { principale: 'btn btn-primario btn-piccolo', secondario: 'btn btn-secondario btn-piccolo', avviso: 'avviso avviso-errore' },
    });
    return `<div class="riu-oggi riu-oggi-scrivi" ${dati}><div class="campo">${campo}</div>${comandi}</div>`;
  }
  const { righe, comando } = segni.parole(stato);
  const testi = [...(stato.segnata ? ['<b>Per la riunione</b>'] : []), ...righe.map(scappaHtml)];
  // Il segno che il server ha porta alla foto in «Riunione»; uno che aspetta non ci è ancora.
  const inRiunione = stato.segnata && stato.sulServer && !stato.aspetta;
  const detta = `${segni.SEGNO}<span>${testi.join('<br>')}</span>`;
  return `<div class="riu-oggi" ${dati}>${testi.length === 0 ? ''
    : inRiunione ? `<a class="riu-detta" href="#/riunione?foto=${encodeURIComponent(r.id)}">${detta}</a>`
      : `<div class="riu-detta">${detta}</div>`}${comando
    ? `<button class="btn btn-secondario btn-piccolo" type="button" data-segno="apri">${comando}</button>` : ''}</div>`;
}

// L'avviso in cima e il controllo che gira da solo: come nel modulo Bolle,
// con la parola di questo modulo.
const NOME_ELEMENTO = { uno: 'foto o video', tanti: 'foto o video' };
function aggiornaAvviso(record) {
  const riquadro = radice && radice.querySelector('#foto-avviso');
  if (!riquadro) return false;
  const righe = righeAvvisoRitardo(elementiInRitardo(record), NOME_ELEMENTO);
  riquadro.innerHTML = righe.map(r => `<span class="riga" data-caso="${r.caso}">${scappaHtml(r.testo)}</span>`).join('')
    + (righe.length > 0 ? '<span class="vai">Tocca per vedere la coda invii</span>' : '');
  riquadro.classList.toggle('nascosto', righe.length === 0);
  return true;
}

let timerRitardo = null;
function avviaControlloRitardo() {
  clearInterval(timerRitardo);
  timerRitardo = setInterval(async () => {
    if (!radice || !radice.querySelector('#foto-avviso')) {
      clearInterval(timerRitardo);
      timerRitardo = null;
      return;
    }
    aggiornaAvviso(await coda.elenca());
  }, CONTROLLO_RITARDO_MS);
}

// Da dove arriva un file cambia cosa si sa della sua ora, ed è l'unica cosa
// che lo dice: `input-camera` è la fotocamera del telefono aperta DALL'APP —
// la foto è stata scattata in questo momento, l'ora del file dista secondi
// dallo scatto anche se l'EXIF manca. Dalla galleria no: lì un file senza EXIF
// può essere di tre mesi fa.
async function gestisciFile(evento) {
  const input = evento.target;
  const file = [...input.files];
  input.value = '';
  await aggiungiFile(file, input.id === 'input-camera' ? 'fotocamera-telefono' : 'galleria');
}

// Fotocamera interna: si scatta più volte di fila senza uscire dall'app.
// Qui non c'è raggruppamento — ogni foto è una foto — ma il gesto è lo stesso
// del modulo Bolle, così chi usa l'app impara una sola cosa.
// «Usa la fotocamera» (la fotocamera del telefono) è la riserva di «Fotografa»:
// dalla 0.63.1 non sta più nel riquadro, dove sembrava un doppione, ma compare
// solo dentro l'avviso d'errore della fotocamera, come suo comando (Designer,
// 09/12/2026 23:55, §2.5). Da PC la riserva è «Scegli un file», già a video.
const comandoRiserva = () => (tipoDispositivo() !== 'pc'
  ? '<label class="btn btn-secondario btn-minore" id="usa-fotocamera-riserva" for="input-camera">&#128247; Usa la fotocamera</label>' : '');

async function apriScatto() {
  const avviso = radice.querySelector('#avviso-foto');
  let esito;
  try {
    esito = await apriFotocamera({
      titolo: 'Foto di cantiere',
      suggerimento: 'Risoluzione originale: scatta pure più foto, poi tocca Fine.',
    });
  } catch (errore) {
    avviso.innerHTML = `<p class="avviso avviso-attenzione">${scappaHtml(errore.message)}</p>${comandoRiserva()}`;
    portaInVista(avviso);
    radice.querySelector('#input-camera').click();
    return;
  }
  // Fatte adesso, qui: l'ora dello scatto non va cercata nell'EXIF (un
  // fotogramma uscito da un canvas non ne ha) perché si sa già.
  await aggiungiFile(esito.file, 'fotocamera-app');
}

// L'ora di uno scatto fatto dentro l'app. Il File viene costruito nell'istante
// in cui si preme il pulsante, e `lastModified` è quell'istante: contano i
// minuti, perché con la fotocamera interna si scattano dieci foto di fila e si
// tocca Fine dopo — con l'ora del Fine risulterebbero tutte fatte insieme.
// Se il valore manca o è fuori scala si usa l'orologio di adesso: resta un'ora
// misurata, non stimata, perché lo scatto è appena avvenuto.
function oraDelloScatto(file) {
  const quando = Number(file && file.lastModified);
  const plausibile = Number.isFinite(quando) && Math.abs(Date.now() - quando) < 12 * 3600 * 1000;
  return plausibile ? timestampDispositivo(new Date(quando)) : timestampDispositivo();
}

// Sotto il 2020 la data di un file di cantiere non è una data: è un orologio
// azzerato, o un file passato per troppe mani. Meglio l'ora dell'invio, che
// almeno si sa cos'è.
const ANNO_MINIMO_RIPIEGO = 2020;

// La data di ripiego per una foto che non ha l'ora dello scatto: `lastModified`
// se è plausibile — non nel futuro, non prima del 2020 — altrimenti l'ora
// dell'invio. Regola data da Francesco il 18/09/2026. La data del file è quasi
// sempre molto più vicina allo scatto dell'ora in cui si preme Invia: una copia
// ridotta viene creata poco dopo lo scatto, e conserva quella.
function oraDiRipiego(file) {
  const quando = Number(file && file.lastModified);
  const plausibile = Number.isFinite(quando) && quando <= Date.now()
    && new Date(quando).getFullYear() >= ANNO_MINIMO_RIPIEGO;
  return plausibile ? timestampDispositivo(new Date(quando)) : timestampDispositivo();
}

// L'ora dello scatto, e se è misurata o stimata. Tre casi, che vanno tenuti
// distinti perché a valle servono distinti:
//
//  - scattata DENTRO l'app: l'istante lo conosce l'app, è lei che scatta.
//    Misurata, `scattoStimato` = 'NO'. Niente EXIF da leggere: un fotogramma
//    uscito da un canvas non ne ha.
//  - scattata dalla fotocamera del telefono aperta dall'app: l'EXIF di solito
//    c'è; se manca, la foto è comunque di un istante fa e l'ora del file dista
//    secondi. Misurata anche questa.
//  - scelta dalla galleria: l'EXIF è l'unica fonte. Se manca non si inventa
//    niente — si ferma e si chiede (`senzaData`).
//
// L'EXIF si legge PRIMA di `preparaImmagine`: la compressione dell'avanzamento
// passa per un canvas, e dal canvas l'EXIF non esce. Leggerla dopo vorrebbe
// dire non leggerla affatto.
async function oraDiScatto(file, provenienza) {
  // L'operatore ha già visto l'avviso e ha scelto di mandarla comunque:
  // l'EXIF non c'è, si è già cercato, non si rilegge.
  if (provenienza === 'ripiego') {
    return { dataScatto: oraDiRipiego(file), scattoStimato: 'SI' };
  }
  if (provenienza === 'fotocamera-app') {
    return { dataScatto: oraDelloScatto(file), scattoStimato: 'NO' };
  }
  const esito = await dataScattoDaFoto(file);
  if (esito.dataScatto) return { dataScatto: esito.dataScatto, scattoStimato: 'NO' };
  if (provenienza === 'fotocamera-telefono') {
    return { dataScatto: oraDelloScatto(file), scattoStimato: 'NO' };
  }
  return {
    dataScatto: '', scattoStimato: 'SI', senzaData: true,
    motivo: esito.motivo, dettaglio: esito.dettaglio,
  };
}

// `voci` c'è solo per le foto che erano da parte, nello stesso ordine di
// `file`: chi entra in coda esce da parte nella stessa scrittura, chi non ci
// entra per un guasto del salvataggio torna da parte.
async function aggiungiFile(file, provenienza = 'galleria', voci = []) {
  if (file.length === 0) return;
  premuteAMemoriaPiena = [];
  const avviso = radice.querySelector('#avviso-foto');
  avviso.innerHTML = `<p class="avviso avviso-info">Preparazione di ${file.length} file&hellip;</p>`;
  const errori = [];
  const nonEntrate = [];
  const troppoGrandi = [];
  const impostazioni = impostazioniFoto();
  // Con le due fasi il tetto è molto più alto: il vincolo non è più la taglia
  // della richiesta ma il tempo di caricamento.
  const limiteMB = impostazioni.dueFasi ? impostazioni.limiteDueFasiMB : impostazioni.limiteMB;
  const limiteByte = limiteMB * 1048576;
  // Prima si ritrova ciò che era da parte: una foto messa da parte adesso non
  // deve risultare anche fra quelle dell'apertura precedente.
  await ritrovaDaParte();
  for (const [indice, singolo] of file.entries()) {
    const prima = voci[indice];
    const daParte = prima && { id: prima.id, conservata: prima.conservata };
    // Da qui in avanti un errore è del salvataggio, non del file.
    let salvando = false;
    try {
      if (eVideo(singolo)) {
        // Il video non si comprime nel browser: se supera il tetto, si dice
        // subito invece di accodarlo e farlo ritentare a vuoto per sempre.
        if (singolo.size > limiteByte) {
          troppoGrandi.push(pesoLeggibile(singolo.size));
          if (prima) await coda.togliDaParte([prima.id]);
          continue;
        }
        const { anteprima, durata } = await anteprimaVideo(singolo);
        // Punto aperto dichiarato: l'ora di ripresa di un video sta nel
        // contenitore (`mvhd`), non nell'EXIF, e fra MP4 e MOV non è scritta
        // con le stesse convenzioni di fuso. Finché non è letta davvero, il
        // video parte con l'ora di accodamento e `scattoStimato` = 'SI'.
        await coda.aggiungiBozza(singolo, anteprima, singolo.name, TIPO_ARCHIVIO, {
          genere: 'video', estensione: estensioneDi(singolo), durata, daParte,
        });
        continue;
      }
      // **Una lettura sola, subito** (dalla 0.37.4). Da qui in poi si lavora
      // su una copia in memoria: EXIF, firma, preparazione, anteprima e copia
      // in IndexedDB leggevano ognuna il `File` del selettore, e su Android
      // quel riferimento può decadere fra una lettura e l'altra — è il caso
      // del 30/09/2026, due foto rifiutate a mezzogiorno e partite la sera
      // senza toccarle. Se la lettura non riesce nemmeno dopo i tentativi, il
      // file si mette da parte con il SUO caso: la foto è a posto e l'ora ce
      // l'ha, quindi «Aggiungi comunque» sarebbe la cosa sbagliata.
      let leggibile;
      try {
        leggibile = await fileInMemoria(singolo);
      } catch (errore) {
        if (!eLetturaNegata(errore)) throw errore;
        await mettiDaParte({
          file: singolo, provenienza, gruppo: 'lettura',
          motivo: `i byte del file non si sono potuti leggere: ${errore.name || 'errore'}`,
          dettaglio: descriviLettura(errore),
        }, prima);
        continue;
      }
      // Prima la data, poi la preparazione: dopo, l'EXIF non c'è più.
      const quando = await oraDiScatto(leggibile, provenienza);
      // Senza ora dello scatto la foto NON entra in coda: si mette da parte e
      // si chiede. Accodarla e stimare in silenzio è esattamente il difetto
      // misurato il 17/09/2026.
      if (quando.senzaData) {
        // Col file si tiene il MOTIVO: sono nove casi diversi, e fino alla
        // 0.37.1 uscivano a video con una frase sola. Su tre foto di Paolo
        // quella frase non distingueva «non c'è nessun EXIF» da «l'EXIF c'è
        // ma senza data» — due cause diverse, e uno screenshot che non
        // rispondeva a nessuna delle due.
        await mettiDaParte({
          file: leggibile, provenienza, gruppo: gruppoDiMotivo(quando.motivo),
          motivo: quando.motivo, dettaglio: quando.dettaglio,
        }, prima);
        continue;
      }
      const preparata = await preparaImmagine(leggibile);
      if (preparata.size > limiteByte) {
        troppoGrandi.push(pesoLeggibile(preparata.size));
        if (prima) await coda.togliDaParte([prima.id]);
        continue;
      }
      // Estensione e MIME dai byte di quello che parte (dalla 0.42.0): un HEIC
      // parte com'è e si chiama `.heic`, tutto il resto è JPEG. E l'anteprima
      // di un HEIC che il browser non sa disegnare è `null`, non un errore: la
      // foto entra lo stesso, e a video c'è il riquadro.
      const formato = await formatoFoto(preparata, singolo.name);
      const anteprima = formato.heic
        ? await creaAnteprimaHeic(leggibile)
        : await creaAnteprima(leggibile);
      salvando = true;
      await coda.aggiungiBozza(preparata, anteprima, singolo.name, TIPO_ARCHIVIO, {
        genere: 'foto', estensione: formato.estensione, mime: formato.mime,
        dataScatto: quando.dataScatto, scattoStimato: quando.scattoStimato, daParte,
      });
    } catch (errore) {
      // Con la memoria piena il messaggio del browser è in inglese e nel suo
      // gergo: qui il file NON è entrato in coda, e serve che si capisca.
      // Si va avanti con le altre: una più leggera può starci, e una senza
      // l'ora dello scatto va comunque messa da parte.
      if (memoriaPiena(errore)) {
        nonEntrate.push(errore);
        // Una foto che era da parte e non è entrata in coda ci resta.
        if (prima) senzaData.push(prima);
        continue;
      }
      // Una lettura negata che arriva fin qui — dalla decodifica, dalla copia
      // in IndexedDB — è lo stesso caso di prima e va detta allo stesso modo.
      // Fino alla 0.37.3 usciva come «Formato immagine non supportato da
      // questo dispositivo»: stessa causa, un'altra frase, e l'operatore
      // mandato a cercare un originale che aveva già in mano.
      if (eLetturaNegata(errore)) {
        await mettiDaParte({
          file: singolo, provenienza, gruppo: 'lettura',
          motivo: `i byte del file non si sono potuti leggere: ${errore.name || 'errore'}`,
          dettaglio: descriviLettura(errore),
        }, prima);
        continue;
      }
      // Un salvataggio non riuscito si può ritentare: la foto resta da parte.
      // Un file che non si apre no: esce, e il messaggio dice quale.
      if (prima && salvando) senzaData.push(prima);
      else if (prima) await coda.togliDaParte([prima.id]).catch(() => {});
      errori.push(`${singolo.name || 'file'}: ${messaggioSalvataggio(errore, 'la foto')}`);
    }
  }
  if (nonEntrate.length) errori.unshift(messaggioSalvataggio(nonEntrate[0], 'la foto', nonEntrate.length));
  const messaggi = [];
  if (troppoGrandi.length) {
    messaggi.push(`<p class="avviso avviso-attenzione">${troppoGrandi.length === 1
      ? `Un file da ${scappaHtml(troppoGrandi[0])} supera il limite di ${limiteMB} MB e non è stato aggiunto: registra un video più corto.`
      : `${troppoGrandi.length} file superano il limite di ${limiteMB} MB e non sono stati aggiunti: registra video più corti.`}</p>`);
  }
  if (errori.length) messaggi.push(`<p class="avviso avviso-errore">${scappaHtml(errori.join(' · '))}</p>`);
  avviso.innerHTML = messaggi.join('');
  await ridisegna();
}

// «Invia comunque»: le foto messe da parte entrano in coda con la data di
// ripiego e `scattoStimato` = 'SI'. Ripassano da `aggiungiFile` invece di
// avere una strada propria, così il limite di peso, la preparazione
// dell'immagine e la gestione della memoria piena restano scritti una volta.
async function accodaSenzaData() {
  // Solo i gruppi che si possono mandare: quelle che non si sono lette
  // restano da parte, perché l'ora vera è dentro il file e mandarle con una
  // stima sarebbe buttarla via.
  const attesa = senzaData.filter(voce => GRUPPI[voce.gruppo].mandabile);
  senzaData = senzaData.filter(voce => !GRUPPI[voce.gruppo].mandabile);
  await aggiungiFile(attesa.map(voce => voce.file), 'ripiego', attesa);
}

// «Riprova» sui file che non si sono letti: si ripassa da `aggiungiFile` con
// la provenienza di prima, così se stavolta la lettura riesce la foto entra in
// coda con la sua ora vera, misurata, come se il primo tentativo non fosse mai
// andato male. Se fallisce di nuovo, torna qui.
async function riprovaLettura() {
  const attesa = senzaData.filter(voce => voce.gruppo === 'lettura');
  senzaData = senzaData.filter(voce => voce.gruppo !== 'lettura');
  if (attesa.length === 0) return;
  // I file di una stessa ripassata hanno la stessa provenienza: è quella con
  // cui sono stati scelti.
  await aggiungiFile(attesa.map(voce => voce.file), attesa[0].provenienza || 'galleria', attesa);
}

// C17: «Foto inviata.»; più foto «3 foto inviate.», col numero come le bolle
// (Designer, 09/12/2026 08:24).
export const fraseFotoInviate = n => (n === 1 ? 'Foto inviata.' : `${n} foto inviate.`);

async function invia() {
  const commessa = radice.querySelector('#commessa').value;
  // Facoltativa per l'avanzamento — vuota è legittima, e si ricorda anche
  // quella — obbligatoria se in attesa c'è almeno una foto da archiviare.
  const fase = radice.querySelector('#fase').value;
  if (!commessa || !fase) return;
  // Un livello che la fase pretende e che non c'è ferma l'invio: la guardia sta
  // anche qui e non solo sul pulsante, perché il pulsante lo si può premere
  // nell'istante fra due ridisegni.
  if (livelliCorrenti.mancanti.length > 0) return;
  if (faseLottoCorrente.mancante) return;
  // La guardia della firma anche qui: il nome si può cambiare da un'altra scheda.
  if (!impostazioniApp.firma) { vistaSenzaFirma(radice, 'foto'); return; }
  const nota =radice.querySelector('#nota').value.trim();
  const segno = segnoScelto();
  const daConfermare = (await coda.elenca()).filter(r => r.stato === 'bozza').map(r => r.id);
  let quante = 0;
  try {
    quante = await coda.confermaBozze(commessa, impostazioniApp.firma, nota, fase, {
      piano: livelliCorrenti.piano,
      unita: livelliCorrenti.unita,
      prospetto: livelliCorrenti.prospetto,
      scala: livelliCorrenti.scala,
      faseLotto: faseLottoCorrente.faseLotto,
    }, segno && { riga: segni.testoRiga(segno.riga) });
  } catch (errore) {
    // Memoria piena: non ne è passata nemmeno una. Restano pronte, e si dice.
    if (!memoriaPiena(errore)) throw errore;
  }
  if (quante > 0) {
    // C17: la conferma quando il server ha preso tutte le foto.
    // A memoria quasi piena possono passare solo le prime `quante`.
    aspettaConfermaInvio({ ids: daConfermare.slice(0, quante), frase: fraseFotoInviate(quante), paginaDove: '#/foto' });
    coda.incrementaScattate(quante);
  }
  // Le foto rimaste pronte per la memoria piena: la frase la mette `ridisegna`.
  premuteAMemoriaPiena = quante < daConfermare.length ? daConfermare : [];
  // Se qualcuna è rimasta pronta le scelte restano: servono per mandarla.
  if (quante > 0 && quante >= daConfermare.length) {
    // Cantiere, fase e livelli valgono per QUESTO invio — anche se porta più
    // foto — e quello dopo riparte da «— scegli il cantiere —» e «— scegli la
    // fase —». Niente si ricorda sul telefono (fase dalla 0.37.9, cantiere
    // dalla 0.38.0). Vedi `azzeraFase` in core/anagrafica.js.
    radice.querySelector('#commessa').value = '';
    azzeraFase(radice);
    azzeraFaseLotto(radice);
    radice.querySelector('#nota').value = '';
    mettiSegno(null);
  }
  await ridisegna();
  // Il pulsante sta in fondo allo schermo, l'avviso in cima alla scheda.
  const avvisoMemoria = premuteAMemoriaPiena.length > 0 && radice.querySelector('#memoria-invio');
  if (avvisoMemoria) avvisoMemoria.scrollIntoView({ block: 'center', behavior: 'smooth' });
  invio.avvia();
  segni.avvia();
}

async function eliminaBozza(id) {
  if (!window.confirm('Eliminare questa foto?')) return;
  await coda.elimina(id);
  premuteAMemoriaPiena = premuteAMemoriaPiena.filter(altra => altra !== id);
  // Tolta l'ultima foto in bozza, cantiere, fase, posto e nota si svuotano (n. 40).
  if (!(await coda.elenca()).some(r => r.stato === 'bozza')) {
    scelteInBozza = null;
    radice.querySelector('#commessa').value = '';
    azzeraFase(radice);
    azzeraFaseLotto(radice);
    radice.querySelector('#nota').value = '';
    mettiSegno(null);
  }
  await ridisegna();
}

// Le foto confermate di questo telefono rilette dal server (dalla 0.46.0): si
// aggiungono solo quelle che mancano, al massimo quante il telefono ne tiene
// come promemoria («Foto inviate da conservare» nelle impostazioni).
let rilettoDaSolo = false;

async function ricaricaDalServer(el) {
  // Dalla 0.62.0 (F6) la scheda non ha più il pulsante né la riga d'esito:
  // la rilettura gira lo stesso, e l'esito si dice solo se c'è dove dirlo.
  const esito = el.querySelector('#esito-server') || { textContent: '' };
  const pulsante = el.querySelector('#ricarica-server') || {};
  pulsante.disabled = true;
  esito.textContent = 'Lettura dal server in corso…';
  try {
    const { righe, giorni } = await leggiInviiDalServer('foto');
    const tenute = Number(impostazioniFoto().conservaUltime) || 0;
    const aggiunte = await coda.aggiungiDalServer(righe.map(r => ({ ...r, inviatoIl: msDa(r.arrivatoIl) })), tenute);
    if (!el.isConnected) return;
    esito.textContent = righe.length === 0
      ? `Sul server non ci sono foto di questo dispositivo negli ultimi ${giorni} giorni.`
      : `Sul server ${righe.length} foto di questo dispositivo negli ultimi ${giorni} giorni: ${aggiunte === 0
        ? 'qui c\'erano già le più recenti'
        : `${aggiunte} ${aggiunte === 1 ? 'aggiunta' : 'aggiunte'} qui sopra, senza immagine`}${righe.length > aggiunte && aggiunte > 0 ? ` (il dispositivo ne tiene ${tenute})` : ''}.`;
    if (aggiunte > 0) await ridisegna();
  } catch (errore) {
    if (el.isConnected) { esito.textContent = errore.message; mettiComandoCaso(esito, errore.caso); }
  } finally {
    pulsante.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Percorso 4, proposta 4A (Designer, 15/12/2026; «Sì, tutte le A», Francesco,
// 15/12/2026). Vale al telefono e da PC: la forma è una, colonna di 640.
//
// «Piano e alloggio» (era «Unità») c'è da subito, sotto la fase: finché la fase
// non c'è è spento, con «Scegli prima la fase». Prima compariva solo dopo la
// fase, sopra la Nota, cioè fuori dallo schermo. Le voci sono «1A · primo
// piano», col piano dall'anagrafica. Se la fase chiede solo il piano il campo è
// «Piano» (`#campo-piano`, della shell); se non chiede niente sparisce. Lo fa
// questo modulo sopra `sincronizzaLivelli`, che resta com'è: il riquadro di
// «Correggi» e il modulo Bolle non cambiano. **Il dato che viaggia non cambia**:
// le voci hanno lo stesso valore di prima, solo un testo diverso.
//
// La riga «Per le parti comuni usa la fase …» sotto il menù RESTA: la proposta
// la toglieva per la regola «niente righe di spiegazione», ma è una decisione di
// Francesco del 10/10/2026 (master dell'anagrafica, rev. 16, regola 8), e una
// tavola non la scavalca. Va chiesto a lui.
// ---------------------------------------------------------------------------

// Il piano come si dice sta in core/foto-vista.js; qui si riesporta per chi lo cercava qui.
export { pianoAParole };

// Il campo dei livelli sotto la fase, dove la shell non lo mostra ancora.
// Torna la parola del campo spento quando conta fra ciò che manca, se no `null`.
function campoPianoEAlloggio(commessa, fase) {
  const campo = radice.querySelector('#campo-unita');
  const menu = radice.querySelector('#unita');
  const etichetta = radice.querySelector('label[for="unita"]');
  if (!campo || !menu) return null;
  // Un cantiere senza piani in anagrafica (le urbanizzazioni, una commessa
  // nuova) non chiede mai livelli: niente campo, neanche spento.
  const puoChiedere = !commessa || pianiDi(commessa).length > 0;
  const regola = livelliDiFase(fase);
  let attesa = '';
  let nome = 'Piano e alloggio';
  if (puoChiedere && !fase) attesa = 'Scegli prima la fase';
  else if (!commessa && fase && (regola.unita === 'O' || regola.piano === 'O')) {
    // Senza cantiere i livelli non si sanno ancora: il campo resta al suo
    // posto, spento, invece di sparire e ricomparire.
    attesa = 'Scegli prima il cantiere';
    nome = regola.unita === 'O' ? 'Piano e alloggio' : 'Piano';
  }
  if (etichetta) etichetta.textContent = nome;
  if (attesa) {
    campo.classList.remove('nascosto');
    menu.disabled = true;
    menu.innerHTML = `<option value="" selected>${scappaHtml(attesa)}</option>`;
    // La chiave cambia: alla scelta della fase la shell rifà le voci, dal segnaposto.
    menu.dataset.chiave = 'attesa';
    return { parola: nome.toLowerCase(), va: '#unita' };
  }
  menu.disabled = false;
  if (!campo.classList.contains('nascosto')) {
    const segnaposto = menu.querySelector('option[value=""]');
    if (segnaposto) segnaposto.textContent = '— scegli piano e alloggio —';
    const unita = new Map(unitaDi(commessa).map(u => [u.codice, u]));
    for (const voce of menu.querySelectorAll('optgroup > option')) {
      const u = unita.get(voce.value);
      if (u) voce.textContent = `${u.codice} · ${pianoAParole(u.etichettaPiano)}`;
    }
  }
  return null;
}

// I campi che si possono segnare col bordo, nell'ordine a video.
const SELETTORI_CAMPI = ['#commessa', '#fase', '#piano', '#unita', '#prospetto', '#scala', '#fase-lotto'];
// Dalle parole della shell (`livelliMancanti`) alla parola a schermo e al campo.
const LIVELLI_A_SCHERMO = {
  'il piano': { parola: 'piano', va: '#piano' },
  'l’unità': { parola: 'piano e alloggio', va: '#unita' },
  'il prospetto': { parola: 'prospetto', va: '#prospetto' },
  'il lotto': { parola: 'lotto', va: '#scala' },
};

// Tutto ciò che manca per inviare, nell'ordine a video, ognuno con la parola
// che si legge sopra il suo campo: cantiere, fase (o lotto), piano e alloggio,
// piano, prospetto, lotto, la fase dentro il lotto, foto. La categoria non c'è
// più dal 29/09/2026 (tutto va in archivio).
function campiMancanti({ commessa, fase, conLotti, pianoEAlloggio, foto }) {
  const livelli = livelliCorrenti.mancanti.map(m => LIVELLI_A_SCHERMO[m]).filter(Boolean)
    .sort((a, b) => SELETTORI_CAMPI.indexOf(a.va) - SELETTORI_CAMPI.indexOf(b.va));
  return [
    !commessa && { parola: 'cantiere', va: '#commessa' },
    !fase && { parola: conLotti ? 'lotto' : 'fase', va: '#fase' },
    pianoEAlloggio,
    ...livelli,
    faseLottoCorrente.mancante && { parola: 'fase', va: '#fase-lotto' },
    !foto && { parola: 'foto', va: 'foto' },
  ].filter(Boolean);
}

// «Per inviare mancano: fase, piano e alloggio.»: la frase sta in core/errori.js
// (`fraseMancanti`), comune con Bolle; qui si riesporta per chi la cercava qui.
export { fraseMancanti };

// Il salto dal motivo al primo campo che manca: lo porta sotto gli occhi e gli
// dà il fuoco. Per la foto, i comandi per farla.
function vaiAlCampo(dove) {
  if (!radice) return;
  if (dove === 'foto') {
    const comandi = radice.querySelector('.azioni-alternative');
    if (comandi) comandi.scrollIntoView({ block: 'center' });
    const scatto = radice.querySelector('#apri-fotocamera');
    if (scatto && !scatto.classList.contains('nascosto')) scatto.focus({ preventScroll: true });
    return;
  }
  const campo = radice.querySelector(dove);
  if (!campo) return;
  campo.scrollIntoView({ block: 'center' });
  campo.focus({ preventScroll: true });
}

async function ridisegna() {
  // Tutte le viste condividono lo stesso contenitore: la guardia giusta è la
  // presenza degli elementi di questa vista, non "è ancora nel documento".
  if (!radice || !radice.querySelector('#foto-contatori')) return;
  const vista = radice;
  revocaUrl();
  const [record, letti] = await Promise.all([coda.elenca(), coda.elencaSegni().catch(() => [])]);
  // Leggere la coda richiede un attimo, e in quell'attimo l'operatore può
  // essere uscito dal modulo: senza questo controllo il ridisegno cerca gli
  // elementi di una vista che non c'è più e va in errore. Capita davvero,
  // perché durante il caricamento di un video i ridisegni sono continui.
  if (radice !== vista || !vista.querySelector('#foto-contatori')) return;
  segniLetti = new Map(letti.map(s => [s.idFoto, s]));
  controllaConfermaInvio('#/foto', record);
  mostraMemoriaInvio(radice.querySelector('#avviso-foto'), fraseMemoriaDi(record, premuteAMemoriaPiena, invio.fermoPerMemoria()));
  const bozze = record.filter(r => r.stato === 'bozza');
  const inAttesa = record.filter(r => r.stato === 'in_coda' || r.stato === 'invio');
  const inErrore = record.filter(r => r.stato === 'errore');
  const contatori = coda.contatoriOggi();
  aggiornaAvviso(record);

  // Come in Bolle (P5): «· N errori» solo quando ci sono.
  radice.querySelector('#foto-contatori').innerHTML = `<span class="foto-chip"><span class="valore">${contatori.scattate}</span> <span class="etichetta">${contatori.scattate === 1 ? 'scattata' : 'scattate'}</span></span><span class="foto-chip"><span class="valore">${contatori.inviate}</span> <span class="etichetta">${contatori.inviate === 1 ? 'inviata' : 'inviate'}</span></span><span class="foto-chip"><span class="valore">${inAttesa.length}</span> <span class="etichetta">in attesa</span></span><span class="foto-chip errore${inErrore.length > 0 ? ' attivo' : ' nascosto'}"><span class="valore">${inErrore.length}</span> <span class="etichetta">${inErrore.length === 1 ? 'errore' : 'errori'}</span></span>`;

  // Il cantiere si legge qui perché da lui dipendono TUTTI i menù sotto: per
  // un'urbanizzazione al posto delle fasi ci sono i lotti, e per un edificio
  // compaiono i livelli che la fase pretende.
  if (scelteDaRipristinare && bozze.length > 0) {
    radice.querySelector('#commessa').value = scelteDaRipristinare.commessa;
    radice.querySelector('#nota').value = scelteDaRipristinare.nota;
    mettiSegno(scelteDaRipristinare.segno);
  }
  const ripristino = bozze.length > 0 ? scelteDaRipristinare : null;
  scelteDaRipristinare = null;
  const commessaScelta = radice.querySelector('#commessa').value;
  const conLotti = eUrbanizzazione(commessaScelta);
  // La fase è obbligatoria SEMPRE, dalla 0.37.0: ogni foto va in archivio, e
  // una foto d'archivio senza fase non saprebbe in quale cartella andare.
  // Prima dipendeva dalla categoria, che non esiste più. Dalla 0.49.0
  // (revisione grafica, proposta 10) sotto il campo non si dice più in quale
  // cartella finisce la foto: è una cosa dell'ufficio, non di chi scatta.
  radice.querySelector('#aiuto-fase').textContent = '';

  // Fase (o lotto), piano, unità, prospetto: li accende, li spegne e li
  // ricostruisce la shell, con le regole dell'anagrafica. Torna quello che
  // partirà — piano derivato compreso — e cosa manca ancora all'appello.
  // Nessuna fase iniziale: si parte sempre da «— scegli la fase —».
  livelliCorrenti = sincronizzaLivelli(radice, commessaScelta, scappaHtml, '',
    ripristino ? ripristino.livelli : {}, true, { faseObbligatoria: true });
  // Sulle urbanizzazioni, scelto il lotto, la fase (dalla 0.64.0): obbligatoria
  // come la fase degli edifici, perché è la cartella dentro il lotto.
  faseLottoCorrente = sincronizzaFaseLotto(radice, conLotti ? livelliCorrenti.fase : '', '', ripristino ? ripristino.faseLotto : '');
  disegnaSegno(bozze);
  if (bozze.length > 0) {
    scelteInBozza = {
      commessa: commessaScelta, nota: radice.querySelector('#nota').value, segno: segnoScelto(),
      faseLotto: faseLottoCorrente.faseLotto || '',
      livelli: {
        fase: livelliCorrenti.fase || '',
        piano: radice.querySelector('#piano').value, unita: radice.querySelector('#unita').value,
        prospetto: radice.querySelector('#prospetto').value, scala: radice.querySelector('#scala').value,
      },
    };
  } else {
    scelteInBozza = null;
  }
  const pianoEAlloggio = campoPianoEAlloggio(commessaScelta, livelliCorrenti.fase);

  // Foto senza ora dello scatto: fermate prima dell'invio, con le due vie
  // d'uscita scritte. La prima è quella giusta e va detta per prima — l'album
  // «Fotocamera» ha l'originale con l'EXIF intatto; la seconda esiste perché
  // in cantiere non si può bloccare qualcuno su un file che non tornerà.
  const avvisoSenzaData = radice.querySelector('#avviso-senza-data');
  if (senzaData.length === 0 && nonRimaste.length === 0) {
    avvisoSenzaData.innerHTML = '';
  } else {
    // **Un riquadro per CASO, con la frase del caso in testa** (dalla 0.37.4).
    // Prima la frase era una sola per tutti — «non hanno la data di scatto,
    // quasi certamente copie ridotte, cerca gli originali» — e il 30/09/2026
    // è comparsa sopra una foto che la data ce l'aveva: non si era potuta
    // leggere, l'originale era già quello, e la frase mandava a cercare una
    // cosa che non esisteva.
    // L'ordine è quello di `GRUPPI`, non un secondo elenco scritto a mano: fino
    // alla 0.41.1 lo era, e un gruppo nuovo che mancasse qui non comparirebbe a
    // video — niente avviso, niente «Aggiungi comunque», e la foto ferma senza
    // un perché (è successo scrivendo il gruppo `heic`, 0.42.0).
    const ordine = Object.keys(GRUPPI);
    const presenti = ordine.filter(nome => senzaData.some(voce => voce.gruppo === nome));
    const mandabili = senzaData.filter(voce => GRUPPI[voce.gruppo].mandabile);
    const ultimoMandabile = presenti.filter(nome => GRUPPI[nome].mandabile).pop();
    avvisoSenzaData.innerHTML = presenti.map(nome => {
      const gruppo = GRUPPI[nome];
      const voci = senzaData.filter(voce => voce.gruppo === nome);
      const una = voci.length === 1;
      // Le azioni comuni stanno in fondo all'ultimo riquadro mandabile: con
      // un caso solo — che è quasi sempre — il riquadro è esattamente quello
      // di prima, e con più casi i pulsanti non si ripetono.
      const azioni = [];
      if (nome === 'lettura') {
        azioni.push(`<button id="lettura-riprova" class="btn btn-secondario btn-minore" type="button">Riprova</button>`);
        azioni.push(`<button id="lettura-scarta" class="btn btn-secondario btn-minore" type="button">Lascia ${una ? 'perdere questa foto' : 'perdere queste foto'}</button>`);
      }
      if (nome === ultimoMandabile) {
        // Dalla 0.73.0 (n. 64): prima «Scegli l'originale», poi «Aggiungi senza data», uno
        // sotto l'altro, alti 56. Gli id restano quelli di prima.
        const unaSola = mandabili.length === 1;
        azioni.push(`<button id="senza-data-scarta" class="btn btn-secondario btn-minore" type="button">Scegli ${unaSola ? 'l’originale' : 'gli originali'}</button>`);
        azioni.push(`<button id="senza-data-comunque" class="btn btn-secondario btn-minore" type="button">Aggiungi senza data</button>`);
      }
      // Nome del file, peso, tipo e motivo tecnico: solo in «Per l'ufficio», chiuso, e solo
      // per chi amministra (Designer, n. 64: codici, byte e formati là).
      const perUfficio = amministra()
        ? `<details class="per-ufficio"><summary>Per l’ufficio</summary>
          <p class="tenue">${gruppo.spiegazione(una)}</p>
          <ul class="foto-perche">${voci.map(rigaPerche).join('')}</ul></details>`
        : '';
      return `
      <div class="avviso avviso-attenzione senza-data">
        <p><strong>${gruppo.titolo(una)}</strong></p>
        <p>${gruppo.seguito(una)}</p>
        <div class="azioni-alternative">${azioni.join('')}</div>
        ${perUfficio}
      </div>`;
    }).join('') + avvisiNonConservate();
    const capito = avvisoSenzaData.querySelector('#da-parte-capito');
    if (capito) capito.addEventListener('click', () => {
      coda.togliDaParte(nonRimaste).catch(() => {});
      nonRimaste = [];
      ridisegna();
    });
    const riprova = avvisoSenzaData.querySelector('#lettura-riprova');
    if (riprova) riprova.addEventListener('click', () => { riprovaLettura(); });
    const lasciaPerdere = avvisoSenzaData.querySelector('#lettura-scarta');
    if (lasciaPerdere) lasciaPerdere.addEventListener('click', () => {
      scartaDaParte(voce => voce.gruppo === 'lettura');
      ridisegna();
    });
    const comunque = avvisoSenzaData.querySelector('#senza-data-comunque');
    if (comunque) comunque.addEventListener('click', () => { accodaSenzaData(); });
    const scarta = avvisoSenzaData.querySelector('#senza-data-scarta');
    if (scarta) scarta.addEventListener('click', () => {
      scartaDaParte(voce => GRUPPI[voce.gruppo].mandabile);
      ridisegna();
      // «Scegli l'originale» apre subito la galleria: è il gesto che l'etichetta promette.
      const galleria = radice.querySelector('#input-galleria');
      if (galleria) galleria.click();
    });
    if (senzaData.length > 0) portaInVista(avvisoSenzaData);
  }

  const anteprime = radice.querySelector('#anteprime');
  anteprime.innerHTML = bozze.map(r => {
    const video = r.genere === 'video';
    // Un video senza anteprima (formato che il browser non decodifica) resta
    // riconoscibile dall'icona: meglio un riquadro scuro con il simbolo che
    // un'immagine rotta.
    const immagine = r.anteprima
      ? `<img src="${urlFoto(r.anteprima)}" alt="Anteprima"${video ? '' : ` data-apri="${r.id}" role="button" tabindex="0" aria-label="Apri la foto"`}>`
      : video ? '<span class="foto-senza-anteprima">&#127909;</span>'
        : eHeicSenzaAnteprima(r) ? riquadroHeic(r) : `<img src="${urlFoto(r.foto)}" alt="Anteprima" data-apri="${r.id}" role="button" tabindex="0" aria-label="Apri la foto">`;
    return `
    <div class="foto-anteprima${video ? ' e-video' : ''}">
      ${immagine}
      ${video ? '<span class="foto-play" aria-hidden="true">&#9654;</span>' : ''}
      <button class="foto-rimuovi" data-id="${r.id}" aria-label="Rimuovi">&#10005;</button>
      <span class="foto-marchio">${video ? `Video${r.durata ? ` ${durataLeggibile(r.durata)}` : ''} · ` : ''}${pesoLeggibile(r.byte)}</span>
    </div>
  `;
  }).join('');
  for (const pulsante of anteprime.querySelectorAll('.foto-rimuovi')) {
    pulsante.addEventListener('click', () => eliminaBozza(pulsante.dataset.id));
  }
  // Dalla 0.66.6 la foto scattata si apre e si scorre col visore comune. I video
  // non si aprono; un HEIC che il browser non disegna si apre solo se ha
  // un'anteprima.
  const daAprire = bozze.filter(r => r.genere !== 'video'
    && (/^hei[cf]$/.test(String(r.estensione || '')) ? r.anteprima : (r.foto || r.anteprima)));
  const apriBozza = img => {
    assicuraStileFoto();
    apriVisore(daAprire.map((b, i) => ({
      blob: /^hei[cf]$/.test(String(b.estensione || '')) ? b.anteprima : (b.foto || b.anteprima),
      didascalia: `Foto ${i + 1} da mandare`,
    })), Math.max(0, daAprire.findIndex(b => b.id === img.dataset.apri)), 'Foto da mandare');
  };
  for (const img of anteprime.querySelectorAll('img[data-apri]')) {
    img.addEventListener('click', () => apriBozza(img));
    img.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apriBozza(img); } });
  }

  const faseScelta = livelliCorrenti.fase;
  const pulsanteInvia = radice.querySelector('#invia');
  // I livelli non sono mai facoltativi: dove la fase li pretende, senza la
  // scelta non si parte. Il ripiego non esiste di proposito — una foto
  // d'archivio senza piano non saprebbe in quale cartella andare, e una foto
  // che parte con un livello a caso è peggio di una foto ferma.
  pulsanteInvia.disabled = bozze.length === 0 || !commessaScelta
    || !faseScelta || livelliCorrenti.mancanti.length > 0 || faseLottoCorrente.mancante;
  const quantiVideo = bozze.filter(r => r.genere === 'video').length;
  const quanteFoto = bozze.length - quantiVideo;
  const parti = [];
  if (quanteFoto) parti.push(`${quanteFoto} ${quanteFoto === 1 ? 'foto' : 'foto'}`);
  if (quantiVideo) parti.push(`${quantiVideo} ${quantiVideo === 1 ? 'video' : 'video'}`);
  pulsanteInvia.textContent = bozze.length > 0 ? `Invia ${parti.join(' e ')}` : 'Invia';
  // 4A (Designer, 15/12/2026; «Sì, tutte le A», Francesco, 15/12/2026): il
  // motivo dice in una volta TUTTO ciò che manca, con la parola a schermo, e
  // compare appena si è cominciato (una foto, il cantiere o la fase). Sostituisce
  // «Scegli … per inviare.», che diceva solo i campi già comparsi e solo con una
  // foto pronta, e la coda «Sul server le foto si ordinano per fase.» (regola
  // «niente righe di spiegazione»). Il campo che manca ha il bordo app-attesa.
  const mancanti = campiMancanti({
    commessa: commessaScelta, fase: faseScelta, conLotti, pianoEAlloggio, foto: bozze.length > 0,
  });
  const cominciato = bozze.length > 0 || Boolean(commessaScelta) || Boolean(faseScelta);
  const daSegnare = cominciato ? mancanti.map(m => m.va) : [];
  for (const id of SELETTORI_CAMPI) {
    const campo = radice.querySelector(id);
    if (campo) campo.classList.toggle('foto-manca', daSegnare.includes(id) && !campo.disabled);
  }
  radice.querySelector('#avviso-invio').innerHTML = cominciato && mancanti.length > 0
    ? `<button type="button" class="avviso avviso-attenzione foto-motivo" data-va="${scappaHtml(mancanti[0].va)}">${
      scappaHtml(fraseMancanti(mancanti.map(m => m.parola)))}</button>`
    : '';

  const azioni = radice.querySelector('#coda-azioni');
  // «Riprova tutti» solo se almeno una riga ha «Riprova» (Designer, 09/12).
  azioni.innerHTML = inErrore.some(r => rigaErrore(r, { modulo: 'foto' }).comando === 'riprova')
    ? '<button id="riprova-tutti" class="btn btn-secondario btn-piccolo">Riprova tutti</button>'
    : '';
  const riprovaTutti = azioni.querySelector('#riprova-tutti');
  if (riprovaTutti) {
    riprovaTutti.addEventListener('click', async () => {
      for (const r of inErrore) await invio.riprova(r.id);
    });
  }

  const inCoda = record.filter(r => r.stato !== 'bozza').sort((a, b) => b.creatoIl - a.creatoIl);
  const lista = radice.querySelector('#lista-coda');
  // Dalla 0.73.0 (Designer, n. 40): la frase delle foto rilette dal server si dice una volta, in testa a «Oggi».
  radice.querySelector('#frase-dal-server').textContent = inCoda.some(r => r.dalServer)
    ? 'Foto arrivate in ufficio: da qui non si correggono.' : '';
  if (inCoda.length === 0) {
    lista.innerHTML = '';
  } else {
    const scritto = lista.querySelector('#riu-oggi-riga');
    const cursore = scritto && scritto === document.activeElement ? [scritto.selectionStart, scritto.selectionEnd] : null;
    const conServer = fotoServerDisponibile();
    lista.innerHTML = inCoda.map(r => {
      const stato = ETICHETTE_STATO[r.stato] || ETICHETTE_STATO.in_coda;
      const ora = oraNellaRiga(r.creatoIl);
      // Dalla 0.62.0 la riga dice la causa in parole e il comando che serve
      // (core/riga-errore.js); il motivo tecnico resta in `ultimoErrore`.
      const errRiga = r.stato === 'errore' ? rigaErrore(r, { modulo: 'foto', daPc: daPc() }) : null;
      const messaggioErrore = errRiga
        ? `<div class="errore-msg" data-gruppo="${errRiga.gruppo}">${scappaHtml(errRiga.frase)}</div>` : '';
      // Su un video di decine di MB "in corso" senza altro non dice nulla:
      // la percentuale fa capire che sta salendo e non che è bloccato.
      const percentuale = r.byte > 0 && r.byteInviati > 0
        ? Math.min(100, Math.round((r.byteInviati / r.byte) * 100)) : 0;
      const avanzamento = r.stato === 'invio' && percentuale > 0 && !r.byteCaricati
        ? `<div class="tenue">Caricato ${percentuale}%</div>` : '';
      const riprova = !errRiga ? ''
        : errRiga.comando === 'riprova'
          ? `<button class="btn btn-secondario btn-piccolo foto-riprova" data-id="${r.id}">Riprova</button>`
          : errRiga.comando === 'impostazioni'
            ? '<a class="btn btn-secondario btn-piccolo" href="#/foto/impostazioni">Apri le impostazioni</a>' : '';
      // «Correggi» su OGNI foto confermata dal server (dalla 0.46.0, era
      // «Rimanda»: decisione 2 di Francesco del 02/12/2026). Sulle foto non
      // arrivate resta «Riprova». Serve la foto sul dispositivo: rimandare una
      // miniatura al posto dell'originale consegnerebbe all'ufficio una foto
      // peggiore, e una riga riletta dal server la foto non ce l'ha.
      const rimanda = r.stato === 'inviata' && r.foto
        ? `<button class="btn btn-secondario btn-piccolo foto-rimanda" data-id="${r.id}">${
          rimandoAperto === r.id ? 'Chiudi' : 'Correggi'}</button>` : '';
      const giaPresente = r.giaPresente
        ? '<div class="tenue">Era già in raccolta: nessun doppione creato.</div>' : '';
      // Un invio interrotto da una chiusura dell'app riparte da solo: dirlo
      // evita che sembri partito due volte, e spiega perché è tornato in coda.
      const ripreso = r.ripreso
        ? '<div class="tenue">Invio interrotto da una chiusura dell’app: ripreso.</div>' : '';
      const nota = r.nota ? `<div class="tenue">${scappaHtml(r.nota)}</div>` : '';
      const miniatura = r.dalServer
        ? '<span class="foto-miniatura foto-senza-anteprima" title="Arrivata in ufficio">&#9729;</span>'
        : r.anteprima
          ? `<img class="foto-miniatura" src="${urlFoto(r.anteprima)}" alt="">`
          : r.genere === 'video'
            ? '<span class="foto-miniatura foto-senza-anteprima">&#127909;</span>'
            : eHeicSenzaAnteprima(r)
              ? '<span class="foto-miniatura foto-senza-anteprima foto-heic">HEIC</span>'
              : `<img class="foto-miniatura" src="${urlFoto(r.foto)}" alt="">`;
      // Il cantiere porta alle sue ultime foto; una foto inviata, alla foto intera sul server.
      const siApre = conServer && r.stato === 'inviata' && r.genere !== 'video';
      const cantiere = scappaHtml(etichettaCantiere(r.commessa));
      return `
        <li class="foto-voce${r.dalServer ? ' foto-dal-server' : ''}">
          ${siApre ? `<a class="foto-apri" href="${scappaHtml(indirizzoUltime(r.commessa, { foto: r.id }))}" aria-label="Apri la foto">${miniatura}</a>` : miniatura}
          <div class="foto-dettagli">
            <div class="riga">
              ${conServer ? `<a class="coda-cantiere" href="${scappaHtml(indirizzoUltime(r.commessa))}">${cantiere}</a>` : `<span class="coda-cantiere">${cantiere}</span>`}
              <span class="badge ${stato.classe}">${stato.testo}</span>
              <span class="coda-sotto">${etichettaCategoria(r.tipo)
                ? `<span class="foto-tag">${scappaHtml(etichettaCategoria(r.tipo))}</span> ` : ''}${r.genere === 'video'
                ? `<span class="foto-tag">Video${r.durata ? ` ${durataLeggibile(r.durata)}` : ''}</span> ` : ''}${
                [r.fase ? etichettaFaseOLotto(r.fase) : '', r.faseLotto ? etichettaFaseUrbanizzazione(r.faseLotto) : '', scritturaLivelli(r).replace(/^ · /, ''), ora, r.autore]
                  .filter(Boolean).map(x => `<span class="coda-pezzo">${scappaHtml(x)}</span>`).join(' · ')}</span>
            </div>
            ${rigaHeic(r)}
            ${nota}
            ${giaPresente}
            ${ripreso}
            ${avanzamento}
            ${messaggioErrore}
            ${riprova || rimanda ? `<div class="foto-azioni">${riprova}${rimanda}</div>` : ''}
            ${rigaSegno(r)}
          </div>
        </li>
      `;
    }).join('');
    const daScrivere = cursore && lista.querySelector('#riu-oggi-riga');
    if (daScrivere) { daScrivere.focus({ preventScroll: true }); daScrivere.setSelectionRange(...cursore); }
    for (const pulsante of lista.querySelectorAll('.foto-riprova')) {
      pulsante.addEventListener('click', () => invio.riprova(pulsante.dataset.id));
    }
    for (const pulsante of lista.querySelectorAll('.foto-rimanda')) {
      pulsante.addEventListener('click', () => {
        rimandoAperto = rimandoAperto === pulsante.dataset.id ? '' : pulsante.dataset.id;
        ridisegna();
      });
    }
  }

  disegnaRimando(record);
}

// Quello che c'è scritto nel riquadro adesso, e se differisce dall'invio
// originale. Lo leggono sia il ridisegno — per l'etichetta del pulsante — sia
// l'azione: una sola lettura, così il pulsante non può dire una cosa e fare
// l'altra.
function lettureRimando(riquadro, record) {
  const commessa = riquadro.querySelector('#r-commessa').value;
  // Di un'unità il piano e il lotto sono ricavati, non scelti: non sono il
  // punto di partenza del riquadro. Passando poi a «Parti comuni» il menù del
  // piano partirebbe già con il piano dell'unità di prima, cioè con una
  // preselezione che nessuno ha fatto. Dove l'unità è «Parti comuni» il piano è
  // una scelta vera, e il record lo porta.
  // «Tutti gli alloggi» non ricava niente: il lotto, anche «Tutti i lotti», è
  // una scelta vera e il record lo porta (a «Tutti i lotti» la colonna è vuota).
  const daUnita = Boolean(record.unita) && record.unita !== codicePartiComuni() && record.unita !== codiceTutti();
  const tuttiILotti = !record.scala && corpiDistinti(record.commessa)
    && [record.piano, record.unita, record.prospetto].includes(codiceTutti());
  const livelli = sincronizzaLivelli(riquadro, commessa, scappaHtml, 'r-', {
    fase: record.fase || '',
    piano: daUnita ? '' : record.piano || '',
    unita: record.unita || '',
    prospetto: record.prospetto || '',
    scala: daUnita ? '' : record.scala || (tuttiILotti ? codiceTutti() : ''),
  }, true, { faseObbligatoria: true });
  const fl = sincronizzaFaseLotto(riquadro, eUrbanizzazione(commessa) ? livelli.fase : '', 'r-', record.faseLotto || '');
  livelli.faseLotto = fl.faseLotto;
  const nota = riquadro.querySelector('#r-nota').value.trim();
  const uguale = (a, b) => (a || '') === (b || '');
  const cambiato = !uguale(commessa, record.commessa)
    || !uguale(livelli.fase, record.fase)
    || !uguale(livelli.piano, record.piano)
    || !uguale(livelli.unita, record.unita)
    || !uguale(livelli.prospetto, record.prospetto)
    || !uguale(livelli.scala, record.scala)
    || !uguale(livelli.faseLotto, record.faseLotto)
    || !uguale(nota, record.nota);
  // **La fase manca quando non c'è più** (dalla 0.40.0, decisione di Francesco
  // del 26/10/2026). Una foto inviata con una fase uscita dall'elenco
  // (`Interrato`, `ImpiantiDiReteCondominiali`) riapre il riquadro con la fase
  // sul segnaposto, e senza questo controllo «Rimanda corretta» restava accesa e
  // rimandava la foto con `fase` vuota e `piano` perso: in raccolta una foto che
  // non sa in quale cartella andare. Nel modulo Foto la fase è obbligatoria su
  // ogni invio, e «Rimanda» non fa eccezione.
  const mancanti = [!commessa && 'il cantiere', !livelli.fase && 'la fase', ...livelli.mancanti, fl.mancante && 'la fase'].filter(Boolean);
  return { commessa, livelli, nota, cambiato, mancanti };
}

function disegnaRimando(tutti) {
  const riquadro = radice.querySelector('#riquadro-rimando');
  if (!riquadro) return;
  const record = tutti.find(r => r.id === rimandoAperto && r.stato === 'inviata');
  if (!record) {
    if (riquadro.dataset.id) {
      riquadro.dataset.id = '';
      riquadro.innerHTML = '';
    }
    return;
  }
  // Si ricostruisce solo al cambio di foto: a ogni ridisegno si aggiornano i
  // menù e il pulsante, non il markup — altrimenti una correzione a metà
  // sparirebbe perché nel frattempo è finito un invio.
  if (riquadro.dataset.id !== record.id) {
    riquadro.dataset.id = record.id;
    riquadro.innerHTML = `
      <div class="riquadro-rimando">
        <p class="titolo">Correggi questa foto</p>
        <div class="campo">
          <label for="r-commessa">Cantiere</label>
          <select id="r-commessa">${CANTIERI.map(c =>
            `<option value="${scappaHtml(c.codice)}"${c.codice === record.commessa ? ' selected' : ''}>${scappaHtml(c.etichetta)}</option>`).join('')}</select>
        </div>
        ${campiLivelli('r-')}
        ${campoFaseLotto('r-')}
        <div class="campo">
          <label for="r-nota">Nota</label>
          <input id="r-nota" type="text" maxlength="255" value="${scappaHtml(record.nota || '')}">
        </div>
        <p id="r-spiegazione" class="aiuto tenue"></p>
        <div class="azioni-alternative">
          <button id="r-manda" class="btn btn-secondario btn-minore" type="button">Manda corretta</button>
        </div>
        <p id="r-esito" class="tenue"></p>
      </div>`;
    riquadro.querySelector('#r-commessa').addEventListener('change', () => { ridisegna(); });
    for (const id of ['#r-fase', '#r-piano', '#r-unita', '#r-scala', '#r-prospetto', '#r-fase-lotto']) {
      riquadro.querySelector(id).addEventListener('change', () => { ridisegna(); });
    }
    riquadro.querySelector('#r-nota').addEventListener('input', () => { ridisegna(); });
    riquadro.querySelector('#r-manda').addEventListener('click', () => { eseguiRimando(record.id); });
    portaInVista(riquadro);
  }

  const letture = lettureRimando(riquadro, record);
  const pulsante = riquadro.querySelector('#r-manda');
  // Dalla 0.46.0 una strada sola: «Manda corretta», acceso quando qualcosa è
  // cambiato (decisione 2 di Francesco del 02/12/2026). «Rimanda la stessa» non
  // c'è più sulle foto confermate: il server ha già detto che è arrivata.
  pulsante.disabled = letture.mancanti.length > 0 || !letture.cambiato;
  pulsante.textContent = 'Manda corretta';
  riquadro.querySelector('#r-spiegazione').textContent = letture.mancanti.length > 0
    ? `Scegli ${letture.mancanti.join(' e ')} per correggerla.`
    : letture.cambiato
      ? 'Invio nuovo, che dice quale foto corregge: in archivio la foto passa nella cartella giusta.'
      : 'Cambia cantiere, fase, livelli o nota per correggerla.';
}

// Il segno della foto da correggere, se è ancora da vedere: passa alla foto nuova.
async function segnoDaPortare(id) {
  if (!puoSegnare()) return null;
  const letti = await coda.elencaSegni().catch(() => []);
  const stato = segni.statoSegno(id, letti.find(s => s.idFoto === id));
  return stato.segnata && !stato.rifiuto ? { riga: stato.riga } : null;
}

async function eseguiRimando(id) {
  const riquadro = radice.querySelector('#riquadro-rimando');
  const record = (await coda.elenca()).find(r => r.id === id);
  if (!riquadro || !record) return;
  const letture = lettureRimando(riquadro, record);
  if (letture.mancanti.length > 0 || !letture.cambiato) return;
  // Il nome può essere cambiato in un'altra scheda («Riunione»): niente invio senza firma.
  if (!impostazioniApp.firma) { vistaSenzaFirma(radice, 'foto'); return; }
  riquadro.querySelector('#r-manda').disabled = true;
  riquadro.querySelector('#r-esito').textContent = 'In coda…';
  try {
    await coda.rimandaCorretta(id, {
      commessa: letture.commessa,
      fase: letture.livelli.fase,
      piano: letture.livelli.piano,
      unita: letture.livelli.unita,
      prospetto: letture.livelli.prospetto,
      scala: letture.livelli.scala,
      faseLotto: letture.livelli.faseLotto,
      nota: letture.nota,
      autore: impostazioniApp.firma,
      segno: await segnoDaPortare(id),
    });
    // Una foto in più che deve atterrare: va contata, altrimenti il
    // confronto «scattate contro atterrate» non torna.
    coda.incrementaScattate(1);
  } catch {
    riquadro.querySelector('#r-esito').textContent = 'Non è stato possibile mandarla corretta: riprova.';
    riquadro.querySelector('#r-manda').disabled = false;
    return;
  }
  rimandoAperto = '';
  await ridisegna();
  invio.avvia();
  segni.avvia();
}

invio.alCambiamento(() => { ridisegna(); });
segni.alCambiamento(() => { ridisegna(); });

export default {
  id: 'foto',
  // Dalla 0.57.0: spento per la persona del dispositivo registrato, sparisce da
  // home e barra (specifica identità §2.5). Non registrato: sempre, come prima.
  // Dalla 0.62.0 (prova, rilievo 4): come Bolle, chi non firma non vede la tessera.
  visibile: () => moduloAcceso('foto') && (!impostazioniApp.autore || Boolean(impostazioniApp.firma)),
  aperto: () => moduloAcceso('foto'),
  // Dalla 0.62.0 (C18/P12): la shell lo chiede a ogni pagina del modulo.
  nonCollegato: {
    frase: 'Foto cantiere non è collegato: le foto non partono.',
    rotta: '#/foto/impostazioni',
    vero: () => { const i = impostazioniFoto(); return !i.mock && !modoCollegato('foto', i); },
  },
  titolo: 'Foto cantiere',
  descrizione: 'Foto di avanzamento e da archiviare, verso l\'ufficio',
  icona: '🏗️',
  // La sua parte nel QR di configurazione completo (dalla 0.46.0).
  configurazione,
  registra(registraRotta) {
    registraRotta('#/foto', vista);
    registraRotta('#/foto/impostazioni', vistaImpostazioniFoto);
    // Dalla 0.48.0 (specifica 0.48.0 §1): le ultime foto del cantiere.
    registraRotta(ROTTA_ULTIME, vistaUltime);
    registraRotta('#/foto/configura', vistaConfigura);
    registraRotta('#/foto/condividi', vistaCondividi);
    // Invio automatico al ritorno della connettività, anche fuori dalla vista.
    window.addEventListener('online', () => invio.avvia());
    segni.monta();
  },
  // Numeri per la pagina Informazioni: prima li dava solo il modulo Bolle, e
  // un telefono con foto ferme in errore compariva al supporto come «0 in
  // errore» — la pagina che serve proprio a capire cosa è bloccato.
  async stato() {
    const record = await coda.elenca().catch(() => []);
    const progressivo = await coda.progressivoRaggiunto().catch(() => 0);
    return {
      bozze: record.filter(r => r.stato === 'bozza').length,
      inAttesa: record.filter(r => r.stato === 'in_coda' || r.stato === 'invio').length,
      inErrore: record.filter(r => r.stato === 'errore').length,
      oggi: coda.contatoriOggi(),
      righe: [
        ['Numero progressivo raggiunto', progressivo ? String(progressivo) : '—'],
        // Quale copia dell'anagrafica sta girando su questo telefono. Quando
        // l'ufficio dice «ho aggiornato piani e unità» questo numero è la
        // risposta: se è quello vecchio, l'app non ha ancora la copia nuova.
        ['Anagrafica dei livelli', VERSIONE_ANAGRAFICA],
      ],
    };
  },
};
