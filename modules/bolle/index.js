// Modulo Bolle: foto delle bolle di consegna verso il magazzino (capture-only).
// Flusso felice in 4 tocchi: foto → apri il menù del cantiere → scegli il cantiere → Invia.
// Il cantiere non si preseleziona (dalla 0.38.0): si sceglie a ogni invio.
import { impostazioniApp, scappaHtml, vistaSenzaFirma } from '../../core/impostazioni.js';
import { moduloAcceso } from '../../core/accesso.js';
import { fotocameraDisponibile, apriFotocamera, haFotocamera } from '../../core/fotocamera.js';
import { tipoDispositivo } from '../../core/accesso.js';
import { naviga } from '../../core/router.js';
import { oraNellaRiga } from '../../core/orario.js';
import { aspettaConfermaInvio, controllaConfermaInvio } from '../../core/conferma.js';
import { modoCollegato } from '../../core/ponte.js';
import { messaggioSalvataggio, memoriaPiena, righeAvvisoRitardo, fraseMemoriaDi, mostraMemoriaInvio, fraseFaseDaRivedere, fraseMancanti } from '../../core/errori.js';
import { rigaErrore } from '../../core/riga-errore.js';
import { daPc } from '../../core/schermo.js';
import { assicuraStileFoto, apriVisore } from '../../core/foto-vista.js';
import { elementiInRitardo, CONTROLLO_RITARDO_MS, paroleInCoda } from '../../core/coda-invio.js';
import { comprimiInJpeg, creaMiniatura, impronta, rilasciaDecodifica, valutaLeggibilita } from './immagini.js';
import { impostazioniBolle, caricaConfigurazioneLocale } from './impostazioni.js';
import { CANTIERI, etichettaCantiere } from '../../core/cantieri.js';
import { sincronizzaLivelli, campiLivelli, etichettaFaseOLotto, azzeraFase, faseDaRivedere } from '../../core/anagrafica.js';
import * as coda from './coda.js';
import * as invio from './invio.js';
import { vistaImpostazioniBolle } from './vista-impostazioni.js';
import { vistaStorico, ROTTA_MAGAZZINO, conMagazzino, indirizzoBolleArrivate, indirizzoBolla } from './storico.js';
import {
  sostitutaDi, fraseSostituitaBreve, valutaCorrezione, fraseTutteLePagine, fraseUfficioAnnullare, fraseNonArrivata, fraseSenzaFoto,
} from './correzione.js';
import { vistaConfigura, vistaCondividi, configurazione } from './configurazione.js';

export default {
  id: 'bolle',
  // Dalla 0.57.0: spento per la persona del dispositivo registrato, sparisce da
  // home e barra (specifica identità §2.5). Non registrato: sempre, come prima.
  // Dalla 0.62.0 (prova, rilievo 4) chi non firma (la «Riunione») non vede la
  // tessera e la voce: la pagina, aperta da un indirizzo, dice ancora perché.
  visibile: () => moduloAcceso('bolle') && (!impostazioniApp.autore || Boolean(impostazioniApp.firma)),
  aperto: () => moduloAcceso('bolle'),
  // Dalla 0.62.0 (C18/P12): la shell lo chiede a ogni pagina del modulo.
  nonCollegato: {
    frase: 'Bolle non è collegato: le bolle non partono.',
    rotta: '#/bolle/impostazioni',
    vero: () => { const i = impostazioniBolle(); return !i.mock && !modoCollegato('bolle', i); },
  },
  titolo: 'Bolle',
  descrizione: 'Foto delle bolle di consegna verso il magazzino',
  icona: '📷',
  // La sua parte nel QR di configurazione completo (dalla 0.46.0).
  configurazione,
  registra(registraRotta) {
    registraRotta('#/bolle', vista);
    registraRotta('#/bolle/impostazioni', vistaImpostazioniBolle);
    registraRotta('#/bolle/storico', vistaStorico);
    registraRotta('#/bolle/configura', vistaConfigura);
    registraRotta('#/bolle/condividi', vistaCondividi);
    // Invio automatico al ritorno della connettività, anche fuori dalla vista.
    window.addEventListener('online', () => invio.avvia());
    invio.alCambiamento(() => { ridisegna(); });
  },
  // Numeri per la pagina Informazioni. Li dà il modulo, non la shell: la shell
  // non sa — e non deve sapere — che questo modulo tiene uno storico e una
  // numerazione progressiva.
  async stato() {
    const record = await coda.elenca().catch(() => []);
    const storico = await coda.elencaStorico().catch(() => []);
    const progressivo = await coda.progressivoRaggiunto().catch(() => 0);
    const oggi = coda.contatoriOggi();
    return {
      bozze: record.filter(r => r.stato === 'bozza').length,
      inAttesa: record.filter(r => r.stato === 'in_coda' || r.stato === 'invio').length,
      inErrore: record.filter(r => r.stato === 'errore').length,
      oggi,
      righe: [
        ['Bolle nello storico', String(storico.length)],
        ['Numero progressivo raggiunto', progressivo ? String(progressivo) : '—'],
      ],
    };
  },
  // Azzeramento dei contatori del giorno, con i testi di questo modulo: serve
  // quando l'ufficio toglie da SharePoint bolle mandate per sbaglio e i
  // contatori non dicono più quanti siano gli invii veri.
  azzeraGiorno: {
    titolo: 'Riparti col conteggio di oggi',
    spiegazione: [
      // Testo deciso dal Designer (A6, 08/12/2026): una riga, senza spiegazione.
      'Azzera i contatori di oggi. Storico e numeri restano.',
    ],
    async esegui() {
      const prima = coda.azzeraContatoriOggi();
      const tolte = await coda.rimuoviInviate().catch(() => 0);
      const rimaste = (await coda.elenca().catch(() => []))
        .filter(r => r.stato !== 'inviata').length;
      return `Conteggio ripartito da zero (erano ${prima.scattate} scattate e ${prima.inviate} inviate). `
        + `Tolte dall'elenco ${tolte} bolle già arrivate in ufficio; ${rimaste} foto restano sul dispositivo.`;
    },
  },
};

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
let urlDaRevocare = [];

function assicuraStile() {
  if (!document.getElementById('stile-bolle')) {
    const collegamento = document.createElement('link');
    collegamento.id = 'stile-bolle';
    collegamento.rel = 'stylesheet';
    collegamento.href = './modules/bolle/bolle.css';
    document.head.appendChild(collegamento);
  }
}

function urlFoto(blob) {
  const url = URL.createObjectURL(blob);
  urlDaRevocare.push(url);
  return url;
}

function revocaUrl() {
  for (const url of urlDaRevocare) URL.revokeObjectURL(url);
  urlDaRevocare = [];
}

// Le foto in attesa formano una sola bolla di più pagine oppure altrettante
// bolle da una pagina. Dalla 0.62.0 (momento 8 della prova, sì di Francesco
// dell'08/12/2026) con due o più foto lo si sceglie sempre, fra «Una bolla, N
// pagine» e «N bolle diverse»: nessuna scelta predefinita. `null` = non scelto;
// con una foto sola vale una bolla di una pagina, salvo «Aggiungi pagina».
let unaSolaBolla = null;
let bozzeInAttesa = 0;

// 4A anche in Bolle («Sì, tutte le A», Francesco, 15/12/2026): ciò che manca
// per inviare si dice in una volta, con la frase di Foto (`fraseMancanti`, in
// core/errori.js), e toccando il motivo si va al primo campo che manca.
// Sostituisce «Scegli il cantiere per inviare.», il cui tocco non faceva
// niente, e «Scegli prima: una bolla o N bolle diverse.» (FRASE_SCEGLI_PRIMA),
// che con due foto copriva il cantiere mancante. I campi, nell'ordine della
// pagina: cantiere, foto, e con due o più foto la risposta alla domanda.
// La fase non c'è: in Bolle è facoltativa.
// La parola della risposta è «quante bolle sono» (Designer, ritorno sulle
// schermate del 16/12/2026, scelta 2): «Per inviare manca: quante bolle
// sono.». Sostituisce «una bolla o N bolle».
export const parolaRisposta = () => 'quante bolle sono';
export function campiMancanti({ cantiere, foto, scelte }) {
  return [
    !cantiere && { parola: 'cantiere', va: '#cantiere' },
    foto === 0 && { parola: 'foto', va: 'foto' },
    foto > 1 && !scelte && { parola: parolaRisposta(), va: '#scelta-bolle' },
  ].filter(Boolean);
}

// Il salto dal motivo al primo campo che manca, come in Foto: lo porta sotto
// gli occhi e gli dà il fuoco. Per la domanda il fuoco va sulla prima risposta;
// per la foto, sui comandi per farla.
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
  const fuoco = campo.matches('select, button, input') ? campo : campo.querySelector('[data-scelta]');
  if (fuoco) fuoco.focus({ preventScroll: true });
}

// «📦 Bolle arrivate in ufficio ›» (dalla 0.66.7; Designer, percorso 3,
// proposta 3A, 15/12/2026): la prima riga del riquadro «Oggi», per chi cerca
// in Bolle le bolle ricevute, che stanno nel Magazzino. C'è solo per chi ha il
// Magazzino, con la stessa regola del suo descrittore (dispositivo registrato
// e modulo acceso): a un dispositivo non registrato il Magazzino non risponde.
// Porta alle Bolle del cantiere scelto qui sopra; senza cantiere, alla scelta
// del cantiere del Magazzino. «L'ultimo aperto nel Magazzino» non si usa: il
// Magazzino non lo ricorda (nessun dato salvato), e qui non si aggiunge.
export { indirizzoBolleArrivate };

// La fase (o il lotto) all'ultimo ridisegno, e la bolla inviata che si sta
// rimandando. Il riquadro di «Rimanda» sta fuori dalla lista della coda, che
// si ridisegna a ogni cambio di stato di un invio.
let faseCorrente = '';
let rimandoAperto = '';

async function vista(el) {
  if (!impostazioniApp.autore) {
    naviga('#/benvenuto', true);
    return;
  }
  // Dalla 0.55.0: un dispositivo impostato come «Riunione» non firma bolle.
  if (!impostazioniApp.firma) {
    vistaSenzaFirma(el, 'bolle');
    return;
  }
  assicuraStile();
  radice = el;
  await caricaConfigurazioneLocale();
  const impostazioni = impostazioniBolle();
  // **Il cantiere non si preseleziona** (dalla 0.38.0, decisione di Francesco
  // del 06/10/2026). Fino alla 0.37.9 l'ultimo cantiere usato si ricordava e
  // si riproponeva, e con un cantiere in memoria il menù non aveva nemmeno il
  // segnaposto: tornare a «nessuno» era impossibile. Il cantiere è il dato
  // più pesante della bolla — il magazzino lo prende per certo — e nella
  // stessa sessione si mandano bolle di cantieri diversi: uno rimasto
  // dall'invio prima la porterebbe sulla commessa sbagliata senza rumore.
  // Il giro passa da tre a quattro tocchi: uno in più per invio, non per bolla.
  const opzioniCantiere = '<option value="" selected>— scegli il cantiere —</option>'
    + CANTIERI.map(c => `<option value="${scappaHtml(c.codice)}">${scappaHtml(c.etichetta)}</option>`).join('');

  const bannerMock = impostazioni.mock
    ? '<p class="avviso avviso-attenzione">Modalità mock attiva: invii simulati, nessun dato lascia il dispositivo.</p>'
    : '';

  // **In cima, solo quando c'è un problema** (dalla 0.41.0, decisione di
  // Francesco del 26/10/2026): un elemento non arrivato 10 minuti dopo essere
  // entrato in coda. Quando tutto è in ordine qui non c'è niente; i contatori
  // del giorno stanno nella scheda «Oggi» (P5). Un tocco porta alla coda.
  el.innerHTML = `
    <button id="bolle-avviso" class="avviso avviso-attenzione avviso-ritardo nascosto" type="button" aria-live="polite"></button>
    ${bannerMock}
    <!-- Dalla 0.73.0 (Designer, n. 71): per chi ha anche Magazzino la riga è la prima cosa della pagina. -->
    ${conMagazzino() ? `<a class="riga-vai bolle-vai-magazzino bolle-vai-magazzino-testa" href="${ROTTA_MAGAZZINO}"><span class="riga-vai-segno" aria-hidden="true">&#128230;</span>Bolle arrivate in ufficio</a>` : ''}
    <section class="scheda">
      <div class="campo">
        <label for="cantiere">Cantiere</label>
        <select id="cantiere" required>${opzioniCantiere}</select>
      </div>
      <!-- Fase, o LOTTO per le urbanizzazioni: il selettore è quello del modulo
           Foto, dalla shell, condiviso di proposito (deciso il 18/09/2026) —
           quindi anche una bolla di SNU prende il lotto.
           I tre livelli (piano, unità, prospetto) qui NON ci sono: sono le
           cartelle dell'archivio di commessa, e la raccolta delle bolle non ha
           le colonne per riceverli. Chiederli bloccherebbe l'invio per un dato
           che viene scartato all'arrivo. -->
      ${campiLivelli('', false)}
      <div class="azioni-alternative">
        <label class="btn btn-secondario btn-minore" for="input-galleria">&#128194; ${tipoDispositivo() === 'pc' ? 'Scegli un file' : 'Scegli dalla galleria'}</label>
      </div>
      <input id="input-camera" class="nascosto" type="file" accept="image/*" capture="environment">
      <input id="input-galleria" class="nascosto" type="file" accept="image/*" multiple>
      <div id="avviso-foto"></div>
      <!-- Dalla 0.66.7 (Designer, percorso 4, proposta 4A, 15/12/2026) il
           riquadro della composizione sta SOPRA le miniature, subito sotto
           «Scegli dalla galleria»: con due o più foto la domanda «Queste N
           foto sono:» si vede senza scorrere. Prima stava sotto, fuori schermo. -->
      <div id="riquadro-pagine" class="nascosto">
        <p id="stato-bolla" class="bolle-stato-bolla"></p>
        <div id="scelta-bolle"></div>
        <button id="aggiungi-pagina" class="btn btn-secondario btn-minore" type="button">&#43; Aggiungi pagina a questa bolla</button>
        <p id="separa-pagine"></p>
      </div>
      <div id="anteprime" class="bolle-anteprime"></div>
    </section>
    <!-- Scheda «Oggi» (rinnovo 0.62.0, P5): i conti del giorno nella testata,
         una riga per invio, poi le due pagine del modulo. I conti restano
         quelli del collaudo (decisione del 26/10/2026), ma non più in fondo
         staccati: stanno accanto alla coda che contano. -->
    <section id="sezione-coda" class="scheda scheda-oggi">
      <div class="oggi-testa">
        <h2>Oggi</h2>
        <p id="bolle-contatori" class="bolle-contatori oggi-conti"></p>
      </div>
      <div id="coda-azioni"></div>
      <ul id="lista-coda" class="bolle-coda"></ul>
      <div id="riquadro-rimando"></div>
      <nav class="oggi-righe" aria-label="Altre pagine del modulo Bolle">
        <a class="riga-vai bolle-vai-storico" href="#/bolle/storico"><span class="riga-vai-segno" aria-hidden="true">&#128203;</span>Bolle inviate</a>
        <a class="riga-vai" href="#/bolle/impostazioni"><span class="riga-vai-segno" aria-hidden="true">&#9881;&#65039;</span>Impostazioni del modulo Bolle</a>
      </nav>
    </section>
    <div class="spazio-barra" aria-hidden="true"></div>
    <div class="barra-comandi">
      <div id="avviso-cantiere" class="barra-avviso"></div>
      ${fotocameraDisponibile()
        ? '<button id="apri-fotocamera" class="btn btn-primario" type="button">&#128247; Fotografa</button>'
        : '<label class="btn btn-primario" for="input-camera">&#128247; Fotografa</label>'}
      <button id="invia" class="btn btn-successo" disabled>Invia</button>
    </div>
  `;

  el.querySelector('#cantiere').addEventListener('change', () => { ridisegna(); });
  el.querySelector('#fase').addEventListener('change', () => { ridisegna(); });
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
  el.querySelector('#input-galleria').addEventListener('change', gestisciFile);
  el.querySelector('#invia').addEventListener('click', invia);
  // 4A (0.66.7): toccando il motivo si va al primo campo che manca.
  el.querySelector('#avviso-cantiere').addEventListener('click', evento => {
    const motivo = evento.target.closest('[data-va]');
    if (motivo) vaiAlCampo(motivo.dataset.va);
  });
  // Aggiungi pagina: dichiara che le foto in attesa sono una sola bolla e
  // apre subito la fotocamera, così il gesto è uno.
  el.querySelector('#aggiungi-pagina').addEventListener('click', async () => {
    unaSolaBolla = true;
    await ridisegna();
    el.querySelector('#input-camera').click();
  });

  el.querySelector('#bolle-avviso').addEventListener('click', () => {
    el.querySelector('#sezione-coda').scrollIntoView({ block: 'start', behavior: 'smooth' });
  });

  await ridisegna();
  avviaControlloRitardo();
  // Invio automatico a ogni apertura del modulo.
  invio.avvia();
}

// L'avviso in cima: le righe le scrive `core/errori.js`, il conto lo fa il
// motore della coda; qui si mettono a video. Restituisce falso se la vista non
// c'è più.
const NOME_ELEMENTO = { uno: 'bolla', tanti: 'bolle' };
function aggiornaAvviso(record) {
  const riquadro = radice && radice.querySelector('#bolle-avviso');
  if (!riquadro) return false;
  const righe = righeAvvisoRitardo(elementiInRitardo(record), NOME_ELEMENTO);
  riquadro.innerHTML = righe.map(r => `<span class="riga" data-caso="${r.caso}">${scappaHtml(r.testo)}</span>`).join('')
    + (righe.length > 0 ? '<span class="vai">Tocca per vedere la coda invii</span>' : '');
  riquadro.classList.toggle('nascosto', righe.length === 0);
  return true;
}

// Il controllo che gira da solo, anche senza altri eventi: un elemento fermo
// non produce eventi, e l'avviso deve comparire entro un minuto dal
// superamento della soglia. Legge la coda e aggiorna il solo avviso — non
// ridisegna la schermata, che a ogni giro rifarebbe anteprime e menù sotto le
// dita dell'operatore. Si ferma da solo quando la vista non c'è più.
let timerRitardo = null;
function avviaControlloRitardo() {
  clearInterval(timerRitardo);
  timerRitardo = setInterval(async () => {
    if (!radice || !radice.querySelector('#bolle-avviso')) {
      clearInterval(timerRitardo);
      timerRitardo = null;
      return;
    }
    aggiornaAvviso(await coda.elenca());
  }, CONTROLLO_RITARDO_MS);
}

async function gestisciFile(evento) {
  const input = evento.target;
  const file = [...input.files];
  input.value = '';
  await aggiungiFile(file);
}

// La fotocamera interna: si scatta più volte di fila senza uscire. Dalla
// 0.62.0 (momento 8) gli scatti di una sessione NON sono più da soli le pagine
// di una bolla: con due o più foto l'operatore sceglie «una bolla» o «N bolle
// diverse» nel riquadro di composizione (specifica Bolle, rev. 13).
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
      titolo: 'Fotografa la bolla',
      suggerimento: 'Fotografa una pagina dopo l’altra, poi tocca Fine.',
    });
  } catch (errore) {
    // Fotocamera interna non disponibile o permesso negato: si ripiega su
    // quella di sistema, che non richiede permessi al browser.
    avviso.innerHTML = `<p class="avviso avviso-attenzione">${scappaHtml(errore.message)}</p>${comandoRiserva()}`;
    // Il comando sta in fondo allo schermo, il messaggio in cima alla scheda:
    // senza portarlo sotto gli occhi, chi preme vede l'app non fare niente.
    if (typeof avviso.scrollIntoView === 'function') avviso.scrollIntoView({ block: 'center', behavior: 'smooth' });
    radice.querySelector('#input-camera').click();
    return;
  }
  if (esito.file.length === 0) return;
  // Dalla 0.62.0 più scatti non diventano da soli una bolla: lo si sceglie.
  await aggiungiFile(esito.file);
}

async function aggiungiFile(file) {
  if (file.length === 0) return;
  premuteAMemoriaPiena = [];
  const avviso = radice.querySelector('#avviso-foto');
  avviso.innerHTML = `<p class="avviso avviso-info">Elaborazione di ${file.length} foto&hellip;</p>`;
  const errori = [];
  let memoriaEsaurita = '';
  const scarse = [];
  let saltate = 0;
  for (const [indice, singolo] of file.entries()) {
    try {
      // Stessa identica immagine già presente: si avvisa, non si blocca —
      // può esserci un motivo per rimandarla, ma non deve succedere per sbaglio.
      const marchio = await impronta(singolo);
      const gia = await coda.cercaPerImpronta(marchio);
      if (gia && !window.confirm(messaggioDuplicato(gia))) {
        saltate += 1;
        continue;
      }
      // Controllo di leggibilità: avvisa, non blocca. Una bolla mossa scoperta
      // in cantiere si rifà in cinque secondi; scoperta in ufficio è persa.
      const qualita = await valutaLeggibilita(singolo);
      if (qualita.esito === 'scarsa') scarse.push(qualita.motivo);
      const blob = await comprimiInJpeg(singolo);
      const miniatura = await creaMiniatura(singolo);
      await coda.aggiungiBozza(blob, singolo.name, miniatura, marchio, qualita.esito, qualita.motivo);
    } catch (errore) {
      // Memoria piena: la bolla NON è entrata in coda. È il caso in cui il
      // principio «lo scatto non si perde» dipende dall'operatore, quindi il
      // messaggio deve dirgli cosa fare. Con le altre foto non si insiste —
      // possono essere le pagine dopo, e una bolla con un buco in mezzo si
      // ricompone male — ma si dice quante non sono entrate.
      if (memoriaPiena(errore)) {
        memoriaEsaurita = messaggioSalvataggio(errore, 'la bolla', file.length - indice);
        break;
      }
      errori.push(`${singolo.name || 'foto'}: ${messaggioSalvataggio(errore, 'la bolla')}`);
    } finally {
      // Una foto alla volta: la tela di un HEIC decodificato, a piena risoluzione,
      // non resta in memoria mentre si elaborano le successive.
      rilasciaDecodifica(singolo);
    }
  }
  const messaggi = [];
  if (scarse.length) {
    const motivi = [...new Set(scarse)].join(', ');
    messaggi.push(`<p class="avviso avviso-attenzione">${scarse.length === 1
      ? `La foto sembra <strong>${scappaHtml(motivi)}</strong>: se puoi rifalla adesso, prima di inviare.`
      : `${scarse.length} foto sembrano poco leggibili (${scappaHtml(motivi)}): se puoi rifalle adesso, prima di inviare.`}</p>`);
  }
  // La memoria piena si dice da sola: il prefisso «Foto non aggiunte» davanti a
  // «la bolla NON è stata salvata» ripete la stessa cosa due volte.
  if (memoriaEsaurita) messaggi.push(`<p class="avviso avviso-errore">${scappaHtml(memoriaEsaurita)}</p>`);
  if (errori.length) messaggi.push(`<p class="avviso avviso-errore">Foto non aggiunte — ${scappaHtml(errori.join('; '))}</p>`);
  if (saltate) messaggi.push(`<p class="avviso avviso-info">${saltate === 1 ? 'Una foto già presente non è stata aggiunta.' : `${saltate} foto già presenti non sono state aggiunte.`}</p>`);
  avviso.innerHTML = messaggi.join('');
  await ridisegna();
}

function messaggioDuplicato(gia) {
  const quando = String(gia.dataInvio || '');
  const giorno = quando ? `${quando.slice(8, 10)}/${quando.slice(5, 7)}/${quando.slice(0, 4)}` : '';
  const ora = quando ? quando.slice(11, 16) : '';
  const dove = {
    bozza: 'è già tra le foto pronte da inviare',
    coda: 'è già in coda, in attesa di invio',
    inviata: `è già stata inviata il ${giorno} alle ${ora}${gia.commessa ? ` su ${gia.commessa}` : ''}`,
  }[gia.dove];
  return `Questa foto ${dove}.\n\nVuoi aggiungerla di nuovo?`;
}

// C17 (testo deciso: «Bolla inviata.»). Più bolle in un invio: «N bolle inviate.».
export const fraseBolleInviate = n => (n === 1 ? 'Bolla inviata.' : `${n} bolle inviate.`);

async function invia() {
  const selezione = radice.querySelector('#cantiere');
  const cantiere = selezione ? selezione.value : '';
  // La fase è facoltativa: vuota è un valore legittimo — dice che nessuno
  // l'ha indicata — e dalla 0.37.9 è anche lo stato di partenza di ogni invio.
  const selezioneFase = radice.querySelector('#fase');
  const fase = selezioneFase ? selezioneFase.value : '';
  // Dalla 0.66.7 (4A, 15/12/2026) senza cantiere, o con due o più foto senza
  // risposta, «Invia» è spento e la barra dice che cosa manca. Le guardie
  // restano: senza non parte niente, anche se il pulsante fosse acceso da un
  // ridisegno non ancora arrivato; e si va al campo, come toccando il motivo.
  if (!cantiere) { vaiAlCampo('#cantiere'); return; }
  if (bozzeInAttesa > 1 && unaSolaBolla === null) { vaiAlCampo('#scelta-bolle'); return; }
  // La guardia della firma anche qui, non solo all'ingresso: il nome si può
  // cambiare in «Riunione» da un'altra scheda, e la bolla partirebbe senza nome.
  if (!impostazioniApp.firma) { vistaSenzaFirma(radice, 'bolle'); return; }
  // Con una sola foto in attesa il raggruppamento non fa differenza:
  // pagina 1 di 1 in ogni caso.
  const daConfermare = (await coda.elenca()).filter(r => r.stato === 'bozza').map(r => r.id);
  const unaBolla = unaSolaBolla === true || daConfermare.length === 1;
  let quante = 0;
  try {
    quante = await coda.confermaBozze(cantiere, impostazioniApp.firma, unaSolaBolla === true, fase);
  } catch (errore) {
    // Memoria piena: non ne è passata nemmeno una. Restano pronte, e si dice.
    if (!memoriaPiena(errore)) throw errore;
  }
  if (quante > 0) {
    // C17: la conferma quando il server ha preso tutte le pagine.
    // A memoria quasi piena possono passare solo le prime `quante`; di una bolla
    // sola si conferma l'arrivo quando ci sono tutte le pagine.
    aspettaConfermaInvio({ ids: unaBolla ? daConfermare : daConfermare.slice(0, quante), frase: fraseBolleInviate(unaBolla ? 1 : quante), paginaDove: '#/bolle' });
    coda.incrementaScattate(quante);
  }
  // Le foto rimaste pronte per la memoria piena: la frase la mette `ridisegna`.
  premuteAMemoriaPiena = quante < daConfermare.length ? daConfermare : [];
  // Se qualcuna è rimasta pronta le scelte restano: servono per mandarla.
  if (quante > 0 && quante >= daConfermare.length) {
    // Cantiere e fase valgono per QUESTO invio — anche se porta più foto — e
    // quello dopo riparte da «— scegli il cantiere —» e «— nessuna fase —».
    // Niente si ricorda sul telefono: né la fase (dalla 0.37.9, le 38 bolle del
    // 05/10) né il cantiere (dalla 0.38.0). Il menù si riporta indietro qui
    // perché dopo Invia la pagina non si ricarica, e un menù lasciato com'era
    // è una preselezione che nessuno guarda.
    selezione.value = '';
    azzeraFase(radice);
    // La bolla dopo è un'altra: la composizione si chiude qui, altrimenti
    // basterebbe distrarsi per unire due bolle diverse.
    unaSolaBolla = null;
  }
  await ridisegna();
  // Il pulsante sta in fondo allo schermo, l'avviso in cima alla scheda.
  const avvisoMemoria = premuteAMemoriaPiena.length > 0 && radice.querySelector('#memoria-invio');
  if (avvisoMemoria) avvisoMemoria.scrollIntoView({ block: 'center', behavior: 'smooth' });
  invio.avvia();
}

async function eliminaBozza(id) {
  if (!window.confirm('Eliminare questa foto?')) return;
  await coda.elimina(id);
  premuteAMemoriaPiena = premuteAMemoriaPiena.filter(altra => altra !== id);
  await ridisegna();
}

// Ridisegna le parti dinamiche: contatori, anteprime, coda.
async function ridisegna() {
  // Tutte le viste condividono lo stesso contenitore, quindi "è ancora nel
  // documento" non dice nulla: la guardia giusta è la presenza degli elementi
  // di questa vista. Senza, un invio che si conclude mentre l'utente sta
  // guardando lo storico proverebbe a ridisegnare contatori inesistenti.
  if (!radice || !radice.querySelector('#bolle-contatori')) return;
  const vista = radice;
  revocaUrl();
  const record = await coda.elenca();
  // Leggere la coda richiede un attimo, e in quell'attimo si può essere
  // usciti dal modulo: senza questo controllo il ridisegno cerca elementi di
  // una vista che non c'è più.
  if (radice !== vista || !vista.querySelector('#bolle-contatori')) return;
  controllaConfermaInvio('#/bolle', record);
  mostraMemoriaInvio(radice.querySelector('#avviso-foto'), fraseMemoriaDi(record, premuteAMemoriaPiena, invio.fermoPerMemoria()));
  const bozze = record.filter(r => r.stato === 'bozza');
  const inAttesa = record.filter(r => r.stato === 'in_coda' || r.stato === 'invio');
  const inErrore = record.filter(r => r.stato === 'errore');
  const contatori = coda.contatoriOggi();
  aggiornaAvviso(record);

  // «3 scattate · 2 inviate · 1 in attesa», e «· 1 errore» solo quando c'è
  // (P5): l'elemento dell'errore resta nel documento, nascosto, perché i
  // collaudi lo leggono anche a zero.
  radice.querySelector('#bolle-contatori').innerHTML = `<span class="bolle-chip"><span class="valore">${contatori.scattate}</span> <span class="etichetta">${contatori.scattate === 1 ? 'scattata' : 'scattate'}</span></span><span class="bolle-chip"><span class="valore">${contatori.inviate}</span> <span class="etichetta">${contatori.inviate === 1 ? 'inviata' : 'inviate'}</span></span><span class="bolle-chip"><span class="valore">${inAttesa.length}</span> <span class="etichetta">in attesa</span></span><span class="bolle-chip errore${inErrore.length > 0 ? ' attivo' : ' nascosto'}"><span class="valore">${inErrore.length}</span> <span class="etichetta">${inErrore.length === 1 ? 'errore' : 'errori'}</span></span>`;

  // Il riquadro di composizione compare dalla PRIMA foto: è lì che serve la
  // scelta fra "aggiungo una pagina" e "la mando così".
  if (bozze.length === 0) unaSolaBolla = null;
  bozzeInAttesa = bozze.length;
  const piu = bozze.length > 1;
  const riquadroPagine = radice.querySelector('#riquadro-pagine');
  riquadroPagine.classList.toggle('nascosto', bozze.length === 0);
  const numeraPagine = unaSolaBolla === true && piu;
  // Con due o più foto: la domanda e le due risposte, nella forma della scelta
  // della validazione (Designer, 08/12/2026); uno sotto l'altro al telefono.
  // Dalla 0.66.7 (4A) la frase «Scegli prima: …» sotto la domanda non c'è più:
  // ciò che manca lo dice la barra, in una volta.
  const sceltaBolle = radice.querySelector('#scelta-bolle');
  sceltaBolle.innerHTML = piu ? `
    <p class="bolle-domanda" id="scelta-domanda">Queste ${bozze.length} foto sono:</p>
    <div class="selettore-tema bolle-scelta" role="radiogroup" aria-labelledby="scelta-domanda">
      <button type="button" role="radio" data-scelta="una" aria-checked="${unaSolaBolla === true}">Una bolla, ${bozze.length} pagine</button>
      <button type="button" role="radio" data-scelta="separate" aria-checked="${unaSolaBolla === false}">${bozze.length} bolle diverse</button>
    </div>` : '';
  for (const b of sceltaBolle.querySelectorAll('[data-scelta]')) {
    b.addEventListener('click', () => { unaSolaBolla = b.dataset.scelta === 'una'; ridisegna(); });
  }
  radice.querySelector('#stato-bolla').innerHTML = piu ? '' : bozze.length === 0 ? '' : unaSolaBolla === true
    ? 'Stai componendo <strong>una sola bolla di 1 pagina</strong>.'
    : 'Questa foto è <strong>una bolla di una pagina</strong>. Se la bolla continua su un altro foglio, aggiungi la pagina.';
  // «Aggiungi pagina» solo dove non è ambiguo: una foto sola, o una bolla già
  // scelta (prova, rilievo 28: con 3 bolle diverse non si capiva a quale).
  radice.querySelector('#aggiungi-pagina').classList.toggle('nascosto', piu && unaSolaBolla !== true);
  // Via d'uscita se "Aggiungi pagina" è stato premuto per sbaglio: senza,
  // l'unico rimedio sarebbe cancellare le foto e rifarle.
  radice.querySelector('#separa-pagine').innerHTML = unaSolaBolla === true && piu
    ? '<button id="separa" class="btn btn-secondario btn-minore" type="button">Non sono la stessa bolla: mandale separate</button>'
    : '';
  const separa = radice.querySelector('#separa');
  if (separa) {
    separa.addEventListener('click', () => { unaSolaBolla = false; ridisegna(); });
  }

  const anteprime = radice.querySelector('#anteprime');
  anteprime.innerHTML = bozze.map((r, indice) => `
    <div class="bolle-anteprima${r.qualita === 'scarsa' ? ' poco-leggibile' : ''}">
      <img src="${urlFoto(r.foto)}" alt="Anteprima bolla" data-apri="${indice}" role="button" tabindex="0" aria-label="Apri la foto${numeraPagine ? ` della pagina ${indice + 1}` : ''}">
      <button class="bolle-rimuovi" data-id="${r.id}" aria-label="Rimuovi foto">&#10005;</button>
      ${numeraPagine ? `<span class="bolle-pagina">pag. ${indice + 1}</span>` : ''}
      ${r.qualita === 'scarsa'
        ? `<span class="bolle-marchio-qualita" title="${scappaHtml(r.motivoQualita)}">&#9888; ${scappaHtml(r.motivoQualita)}</span>`
        : ''}
    </div>
  `).join('');
  for (const pulsante of anteprime.querySelectorAll('.bolle-rimuovi')) {
    pulsante.addEventListener('click', () => eliminaBozza(pulsante.dataset.id));
  }
  // Dalla 0.66.6 la foto scattata si apre e si scorre col visore comune, prima di
  // mandarla: si controlla che la bolla sia leggibile, pagina per pagina.
  const apriBozza = img => {
    assicuraStileFoto();
    apriVisore(bozze.map((b, i) => ({ blob: b.foto, didascalia: numeraPagine ? `Pagina ${i + 1} da mandare` : `Foto ${i + 1} da mandare` })),
      Number(img.dataset.apri), numeraPagine ? 'Pagine da mandare' : 'Foto da mandare');
  };
  for (const img of anteprime.querySelectorAll('img[data-apri]')) {
    img.addEventListener('click', () => apriBozza(img));
    img.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apriBozza(img); } });
  }

  const selezione = radice.querySelector('#cantiere');
  const cantiereScelto = selezione ? selezione.value : '';
  // Fase, o lotto dove la commessa è un'urbanizzazione: il menù lo costruisce
  // la shell, con le stesse regole del modulo Foto. Senza livelli: l'ultimo
  // argomento è `false`.
  // Nessuna fase iniziale: si parte sempre da «— nessuna fase —».
  faseCorrente = sincronizzaLivelli(radice, cantiereScelto, scappaHtml, '',
    {}, false).fase;
  const vaiMagazzino = radice.querySelector('.bolle-vai-magazzino');
  if (vaiMagazzino) vaiMagazzino.setAttribute('href', indirizzoBolleArrivate(cantiereScelto));
  // Dalla 0.66.7 (Designer, percorso 4, proposta 4A, 15/12/2026) con due o più
  // foto «Invia» resta spento finché non si risponde alla domanda, e la barra
  // lo dice da subito. Sostituisce la strada (a) dell'08/12/2026: Invia acceso
  // e la frase solo dopo il tocco, mentre la domanda stava fuori schermo.
  const sceltaMancante = piu && unaSolaBolla === null;
  const pulsanteInvia = radice.querySelector('#invia');
  pulsanteInvia.disabled = bozze.length === 0 || !cantiereScelto || sceltaMancante;
  pulsanteInvia.textContent = bozze.length === 0
    ? 'Invia'
    : numeraPagine
      ? `Invia 1 bolla di ${bozze.length} pagine`
      : bozze.length === 1
        ? 'Invia 1 bolla'
        : unaSolaBolla === null
          ? 'Invia'
          : `Invia ${bozze.length} bolle separate`;
  const avvisoCantiere = radice.querySelector('#avviso-cantiere');
  // 4A (0.66.7): appena si è cominciato (una foto o il cantiere) il motivo dice
  // in una volta tutto ciò che manca, ed è un pulsante che porta al primo campo
  // che manca. Il cantiere che manca ha il bordo app-attesa, come in Foto.
  const cominciato = bozze.length > 0 || Boolean(cantiereScelto);
  const mancanti = campiMancanti({ cantiere: cantiereScelto, foto: bozze.length, scelte: !sceltaMancante });
  if (selezione) selezione.classList.toggle('bolle-manca', cominciato && !cantiereScelto);
  avvisoCantiere.innerHTML = cominciato && mancanti.length > 0
    ? `<button type="button" class="avviso avviso-attenzione bolle-motivo" data-va="${scappaHtml(mancanti[0].va)}">${
      scappaHtml(fraseMancanti(mancanti.map(m => m.parola)))}</button>`
    // Dalla 0.62.0 (prova, rilievo 25): «Invia» spento si spiega anche a coda vuota.
    : !cominciato ? '<p class="tenue" id="invia-perche">Prima fotografa la bolla, poi scegli il cantiere.</p>' : '';

  const azioni = radice.querySelector('#coda-azioni');
  // «Riprova tutti» solo se almeno una riga ha «Riprova» (Designer, 09/12).
  azioni.innerHTML = inErrore.some(r => rigaErrore(r, { modulo: 'bolle' }).comando === 'riprova')
    ? '<button id="riprova-tutti" class="btn btn-secondario btn-piccolo">Riprova tutti</button>'
    : '';
  const riprovaTutti = azioni.querySelector('#riprova-tutti');
  if (riprovaTutti) {
    riprovaTutti.addEventListener('click', async () => {
      for (const record of inErrore) await invio.riprova(record.id);
    });
  }

  const inCoda = record.filter(r => r.stato !== 'bozza').sort((a, b) => b.creatoIl - a.creatoIl);
  const lista = radice.querySelector('#lista-coda');
  if (inCoda.length === 0) {
    lista.innerHTML = '';
  } else {
    lista.innerHTML = inCoda.map(r => {
      const stato = ETICHETTE_STATO[r.stato] || ETICHETTE_STATO.in_coda;
      const ora = oraNellaRiga(r.creatoIl);
      // Dalla 0.62.0 la riga dice la causa in parole e il comando che serve
      // (core/riga-errore.js); il motivo tecnico resta in `ultimoErrore`.
      const errRiga = r.stato === 'errore' ? rigaErrore(r, { modulo: 'bolle', daPc: daPc() }) : null;
      const messaggioErrore = errRiga
        ? `<div class="errore-msg" data-gruppo="${errRiga.gruppo}">${scappaHtml(errRiga.frase)}</div>` : '';
      const riprova = !errRiga ? ''
        : errRiga.comando === 'riprova'
          ? `<button class="btn btn-secondario btn-piccolo bolle-riprova" data-id="${r.id}">Riprova</button>`
          : errRiga.comando === 'impostazioni'
            ? '<a class="btn btn-secondario btn-piccolo" href="#/bolle/impostazioni">Apri le impostazioni</a>' : '';
      // «Correggi» su OGNI bolla confermata dal server (dalla 0.46.0, era
      // «Rimanda»: decisione 2 di Francesco del 02/12/2026). Sulle bolle non
      // arrivate resta «Riprova». Classe e id restano quelli di prima.
      // Dalla 0.66.5 una bolla già corretta non ha più «Correggi»: la riga dice
      // da quale è sostituita (modules/bolle/correzione.js).
      const sostituta = r.stato === 'inviata' ? sostitutaDi(r, record) : null;
      const rimanda = r.stato === 'inviata' && r.foto && !sostituta
        ? `<button class="btn btn-secondario btn-piccolo bolle-rimanda" data-id="${r.id}">${
          rimandoAperto === r.id ? 'Chiudi' : 'Correggi'}</button>` : '';
      const giaCorretta = sostituta
        ? `<div class="tenue bolle-gia-corretta">${sostituta.stato === 'inviata'
          ? `<a class="bolle-legame" href="${indirizzoBolla(sostituta.id)}">${scappaHtml(fraseSostituitaBreve(sostituta))}</a>` : scappaHtml(fraseSostituitaBreve(sostituta))}</div>` : '';
      // Una bolla inviata è nello storico di questo telefono: la miniatura la apre.
      const miniatura = `<img class="bolle-miniatura" src="${urlFoto(r.foto)}" alt="">`;
      const giaPresente = r.giaPresente
        ? '<div class="tenue">Era già in raccolta: nessun doppione creato.</div>' : '';
      const ripreso = r.ripreso
        ? '<div class="tenue">Invio interrotto da una chiusura dell’app: ripreso.</div>' : '';
      return `
        <li class="bolle-voce">
          ${r.stato === 'inviata' ? `<a class="bolle-apri" href="${indirizzoBolla(r.id)}" aria-label="Apri la bolla">${miniatura}</a>` : miniatura}
          <div class="bolle-dettagli">
            <div class="riga">
              <span class="coda-cantiere">${Number(r.pagine) > 1 ? `<span class="bolle-pagina-riga">pag. ${r.pagina}/${r.pagine}</span> ` : ''}${scappaHtml(etichettaCantiere(r.cantiere))}</span>
              <span class="badge ${stato.classe}">${stato.testo}</span>
              <span class="coda-sotto">${
                [r.fase ? etichettaFaseOLotto(r.fase) : '', ora, r.autore].filter(Boolean)
                  .map(x => `<span class="coda-pezzo">${scappaHtml(x)}</span>`).join(' · ')}</span>
            </div>
            ${giaPresente}
            ${giaCorretta}
            ${ripreso}
            ${messaggioErrore}
            ${riprova || rimanda ? `<div class="bolle-azioni">${riprova}${rimanda}</div>` : ''}
          </div>
        </li>
      `;
    }).join('');
    for (const pulsante of lista.querySelectorAll('.bolle-riprova')) {
      pulsante.addEventListener('click', () => invio.riprova(pulsante.dataset.id));
    }
    for (const pulsante of lista.querySelectorAll('.bolle-rimanda')) {
      pulsante.addEventListener('click', () => {
        rimandoAperto = rimandoAperto === pulsante.dataset.id ? '' : pulsante.dataset.id;
        ridisegna();
      });
    }
  }

  disegnaRimando(record);
}

// Quello che c'è scritto nel riquadro adesso, e se differisce dall'invio
// originale: lo leggono sia il ridisegno, per l'etichetta del pulsante, sia
// l'azione — una sola lettura, così il pulsante non può dire una cosa e farne
// un'altra.
//
// Dalla 0.41.1 la fase della bolla non si perde in silenzio (decisione di
// Francesco del 27/10/2026). Due cose:
// - cambiando il cantiere il menù della fase torna alla fase della bolla, se
//   il cantiere nuovo la offre (`faseDallaBolla`): prima ripartiva dal
//   segnaposto, e da MAR a MNG la bolla partiva con `fase: ""`;
// - se la fase della bolla non è fra le voci per il cantiere scelto, il menù
//   sta sul segnaposto e il pulsante resta spento finché non si sceglie una
//   voce, con la frase del caso (`daRivedere`). Prima il pulsante era acceso
//   su «Rimanda corretta» e la bolla ripartiva senza fase.
function lettureRimando(riquadro, record) {
  const cantiere = riquadro.querySelector('#r-cantiere').value;
  const livelli = sincronizzaLivelli(riquadro, cantiere, scappaHtml, 'r-',
    { fase: record.fase || '' }, false, { faseDallaBolla: true });
  const uguale = (a, b) => (a || '') === (b || '');
  const cambiato = !uguale(cantiere, record.cantiere) || !uguale(livelli.fase, record.fase);
  const mancanti = [!cantiere && 'il cantiere'].filter(Boolean);
  const daRivedere = livelli.fase ? null : faseDaRivedere(cantiere, record.fase);
  return { cantiere, livelli, cambiato, mancanti, daRivedere };
}

function disegnaRimando(tutti) {
  const riquadro = radice.querySelector('#riquadro-rimando');
  if (!riquadro) return;
  const trovato = tutti.find(r => r.id === rimandoAperto && r.stato === 'inviata');
  const record = trovato && !sostitutaDi(trovato, tutti) ? trovato : null;
  if (!record) {
    if (riquadro.dataset.id) {
      riquadro.dataset.id = '';
      riquadro.innerHTML = '';
    }
    return;
  }
  if (riquadro.dataset.id !== record.id) {
    riquadro.dataset.id = record.id;
    riquadro.innerHTML = `
      <div class="riquadro-rimando">
        <p class="titolo">Correggi questa bolla</p>
        <div class="campo">
          <label for="r-cantiere">Cantiere</label>
          <select id="r-cantiere">${CANTIERI.map(c =>
            `<option value="${scappaHtml(c.codice)}"${c.codice === record.cantiere ? ' selected' : ''}>${scappaHtml(c.etichetta)}</option>`).join('')}</select>
        </div>
        ${campiLivelli('r-', false)}
        <p id="r-spiegazione" class="aiuto tenue"></p>
        <p id="r-ufficio" class="aiuto tenue" hidden></p>
        <div class="azioni-alternative">
          <button id="r-manda" class="btn btn-secondario btn-minore" type="button">Manda corretta</button>
        </div>
        <p id="r-esito" class="tenue"></p>
      </div>`;
    riquadro.querySelector('#r-cantiere').addEventListener('change', () => { ridisegna(); });
    riquadro.querySelector('#r-fase').addEventListener('change', () => { ridisegna(); });
    riquadro.querySelector('#r-manda').addEventListener('click', () => { eseguiRimando(record.id); });
  }

  const letture = lettureRimando(riquadro, record);
  // Si corregge tutta la bolla (0.71.2): se una pagina non è arrivata o ha perso la foto, non si manda.
  const valutazione = valutaCorrezione(record, tutti);
  const nonSiCorregge = valutazione.caso === 'non_arrivata' ? fraseNonArrivata : valutazione.caso === 'senza_foto' ? fraseSenzaFoto(valutazione.senzaFoto) : '';
  const quante = valutazione.pagine.length;
  const pulsante = riquadro.querySelector('#r-manda');
  // Con più pagine l'azione per l'ufficio non si mostra a chi è in cantiere: la vede solo chi ha il Magazzino
  // (Designer, 20/12/2026, guasto n. 47).
  const ufficio = riquadro.querySelector('#r-ufficio');
  ufficio.textContent = fraseUfficioAnnullare;
  ufficio.hidden = !(quante > 1 && conMagazzino() && letture.cambiato);
  // Dalla 0.46.0 una strada sola: «Manda corretta», acceso quando qualcosa è
  // cambiato. «Rimanda la stessa» non c'è più sulle bolle confermate: il server
  // ha già detto che è arrivata.
  pulsante.disabled = Boolean(nonSiCorregge) || letture.mancanti.length > 0 || Boolean(letture.daRivedere) || !letture.cambiato;
  pulsante.textContent = 'Manda corretta';
  riquadro.querySelector('#r-spiegazione').textContent = nonSiCorregge ? nonSiCorregge
    : letture.mancanti.length > 0
    ? `Scegli ${letture.mancanti.join(' e ')} per correggerla.`
    : letture.daRivedere ? fraseFaseDaRivedere(letture.daRivedere)
    : letture.cambiato
      ? (quante > 1 ? fraseTutteLePagine(quante)
        : 'Invio nuovo, con un identificativo nuovo: quella già mandata resta in magazzino e va annullata dall’ufficio.')
      : 'Cambia il cantiere o la fase per correggerla.';
}

async function eseguiRimando(id) {
  const riquadro = radice.querySelector('#riquadro-rimando');
  const tutti = await coda.elenca();
  const record = tutti.find(r => r.id === id);
  // Già corretta (dalla 0.66.5): anche qui, non solo sul pulsante.
  if (!riquadro || !record || sostitutaDi(record, tutti)) return;
  const letture = lettureRimando(riquadro, record);
  // La guardia anche qui, non solo sul pulsante: lo si può premere
  // nell'istante fra due ridisegni.
  if (letture.mancanti.length > 0 || letture.daRivedere || !letture.cambiato) return;
  // Il nome può essere cambiato in un'altra scheda («Riunione»): niente invio senza firma.
  if (!impostazioniApp.firma) { vistaSenzaFirma(radice, 'bolle'); return; }
  riquadro.querySelector('#r-manda').disabled = true;
  riquadro.querySelector('#r-esito').textContent = 'In coda…';
  try {
    // Tutte le pagine della bolla, sullo stesso cantiere nuovo; una correzione non è una bolla in
    // più e non si conta fra le scattate (0.71.2, guasto n. 47).
    const esito = await coda.correggiBolla(id, {
      cantiere: letture.cantiere,
      fase: letture.livelli.fase,
      autore: impostazioniApp.firma,
    });
    if (esito.esito !== 'ok') {
      riquadro.querySelector('#r-esito').textContent = esito.esito === 'senza_foto' ? fraseSenzaFoto(esito.pagine)
        : esito.esito === 'non_arrivata' ? fraseNonArrivata : 'Questa bolla è già stata corretta.';
      riquadro.querySelector('#r-manda').disabled = false;
      return;
    }
  } catch {
    riquadro.querySelector('#r-esito').textContent = 'Non è stato possibile mandarla corretta: riprova.';
    riquadro.querySelector('#r-manda').disabled = false;
    return;
  }
  rimandoAperto = '';
  await ridisegna();
  invio.avvia();
}
