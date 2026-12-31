// Bootstrap della shell: registro moduli, rotte, service worker.
import {
  avviaRouter, registraRotta, naviga, ridisegnaRotta, impostaGuardia, mettiIndietro, genitoreDi,
} from './router.js';
import { vistaRegistrazione, guardiaRegistrazione } from './registrazione.js';
import { vistaGestione } from './gestione.js';
import { vistaInvito } from './invito.js';
import { vistaCollega } from './collega.js';
import { vistaHome } from './home.js';
import { impostazioniApp, vistaBenvenuto, vistaImpostazioniApp } from './impostazioni.js';
import { vistaInformazioni } from './informazioni.js';
import { aggiornamentoPronto } from './versione.js';
import { alCambioDiSchermo } from './schermo.js';
import { montaBarraModuli, montaLarghezzaBarra } from './barra-moduli.js';
import { chiediMemoriaPersistente } from './memoria-persistente.js';
import { vistaConfiguraTutto, vistaCondividiTutto } from './configurazione-completa.js';
import { avviaRicontrolliAccesso, registrato } from './accesso.js';
import { moduloVisibile, vistaModuloNonAttivo } from './modulo-non-attivo.js';
import { segnalaNonCollegato } from './non-collegato.js';
import { segnaTecnici } from './tecnico.js';

import moduloBolle from '../modules/bolle/index.js';
import moduloFoto from '../modules/foto/index.js';
import moduloRiunione from '../modules/riunione/index.js';
import moduloSegnalazioni from '../modules/segnalazioni/index.js';
import moduloStatoFatture from '../modules/stato-fatture/index.js';
import moduloMagazzino from '../modules/magazzino/index.js';
import moduloSal from '../modules/sal/index.js';
import moduloDecisioni from '../modules/decisioni/index.js';
import moduloGiroFatture from '../modules/giro-fatture/index.js';
import moduloDaPagare from '../modules/giro-fatture/da-pagare.js';
import { vistaFornitore } from '../modules/pagine/fornitore.js';
import { vistaCommessa } from '../modules/pagine/commessa.js';

// Registro dei moduli: aggiungerne uno = importarlo e aggiungerlo qui.
// Lo Stato fatture (dalla 0.50.0) ha la tessera solo sui telefoni abilitati
// (`visibile` nel descrittore).
// Il Magazzino (dalla 0.62.0) in fondo, dopo lo Stato fatture (P4 e H1).
// Il SAL (dalla 0.63.0) dopo il Magazzino: il Magazzino resta subito dopo lo
// Stato fatture (P4, Francesco 08/12/2026).
// Le Decisioni (dalla 0.64.0) per prime: il loro riquadro sta in testa alla Home
// da PC, sopra «Segnalazioni che toccano a te» (Designer, 09/12/2026, §1).
// Il Giro fatture e «Da pagare» (dalla 0.71.0) in fondo: li ha chi li ha nel gestionale.
const moduli = [moduloDecisioni, moduloBolle, moduloFoto, moduloRiunione, moduloSegnalazioni, moduloStatoFatture, moduloMagazzino, moduloSal, moduloGiroFatture, moduloDaPagare];

registraRotta('#/', () => {
  if (!impostazioniApp.autore) {
    naviga('#/benvenuto', true);
    return;
  }
  // Con un solo modulo l'app apre direttamente su di esso;
  // la home/launcher resta raggiungibile dal marchio in testata (#/home).
  naviga(moduli.length === 1 ? `#/${moduli[0].id}` : '#/home', true);
});
registraRotta('#/home', el => vistaHome(el, moduli));
registraRotta('#/benvenuto', vistaBenvenuto);
// Titolo di pagina anche per le Impostazioni (0.63.1, G6; testo del Designer).
registraRotta('#/impostazioni', el => {
  el.dataset.titolo = 'Impostazioni';
  vistaImpostazioniApp(el, moduli);
  mettiTitoloPagina(el);
});
// I numeri della pagina li dichiarano i moduli: la shell passa il registro.
registraRotta('#/informazioni', el => vistaInformazioni(el, moduli));
// Il QR di configurazione completo (dalla 0.46.0): un link con le impostazioni
// di tutti i moduli che le dichiarano nel descrittore (`configurazione`).
registraRotta('#/configura-tutto', (el, _sotto, parametri) => vistaConfiguraTutto(el, moduli, parametri));
registraRotta('#/condividi-tutto', el => vistaCondividiTutto(el, moduli));
// Dalla 0.57.0 (specifica identità §5 e §6): registrazione del dispositivo e
// gestionale. Con «Solo dispositivi registrati» acceso la guardia lascia a un
// dispositivo non registrato solo la registrazione.
registraRotta('#/registrazione', vistaRegistrazione);
registraRotta('#/gestione', el => vistaGestione(el));
// Dalla 0.58.0: la registrazione con un invito (link o QR del gestionale). I
// moduli servono per salvare l'indirizzo delle funzioni che il link porta.
registraRotta('#/invito', (el, _sotto, parametri) => vistaInvito(el, moduli, parametri));
registraRotta('#/collega', vistaCollega);
// Dalla 0.83.0: la pagina di un fornitore. Riunisce più moduli e non è un modulo: niente tessera.
registraRotta('#/fornitore', vistaFornitore);
// Dalla 0.84.0: la pagina di un cantiere, allo stesso modo.
registraRotta('#/commessa', vistaCommessa);
impostaGuardia(guardiaRegistrazione);
// Dalla 0.62.0 (prova a occhi nuovi, rilievo 66): su un dispositivo registrato
// le pagine di un modulo che la persona non ha non si aprono nemmeno scrivendo
// l'indirizzo a mano. Il server rifiuta già gli invii (`modulo_spento`); qui si
// chiude l'interfaccia. Chi decide è il descrittore (`visibile()`), come per la
// barra e la home: la shell non sa perché un modulo è spento. Un modulo che ha
// già la sua pagina «spento per te» lo dichiara (`dicePaginaSpenta`). Dalla
// 0.62.0 un modulo che si nasconde per altri motivi (Bolle e Foto a chi non
// firma) dichiara `aperto()`: la pagina si apre e dice il caso suo.
for (const modulo of moduli) {
  modulo.registra((prefisso, render) => registraRotta(prefisso, (el, ...resto) => {
    // Titolo di pagina (rinnovo 0.62.0, C1): il nome del modulo, in cima a
    // ogni sua pagina. Lo mette la shell, che il nome lo conosce dal
    // descrittore; una pagina con comandi accanto al titolo lo disegna da sé.
    el.dataset.titolo = modulo.titolo;
    if (registrato() && !modulo.dicePaginaSpenta && !(typeof modulo.aperto === 'function' ? modulo.aperto() : moduloVisibile(modulo))) {
      vistaModuloNonAttivo(el, modulo);
      mettiTitoloPagina(el);
      return;
    }
    const esito = render(el, ...resto);
    mettiTitoloPagina(el);
    // C18/P12 (dalla 0.62.0): il modulo dice se non è collegato.
    segnalaNonCollegato(modulo);
    return esito;
  }));
}

// Il titolo torna anche quando la pagina si ridisegna da sola (una lettura
// arrivata, un passo fatto): basta che il modulo cambi il contenuto della vista.
function mettiTitoloPagina(el) {
  const titolo = el.dataset.titolo;
  if (!titolo || el.querySelector('.titolo-pagina')) return;
  const h1 = document.createElement('h1');
  h1.className = 'titolo-pagina';
  h1.textContent = titolo;
  el.prepend(h1);
}
// «Indietro» (0.63.1) va sopra il titolo: si rimette dopo di lui.
function mettiTestaPagina(el) {
  segnaPagina();
  mettiTitoloPagina(el);
  mettiIndietro(el);
}
new MutationObserver(() => mettiTestaPagina(document.getElementById('vista')))
  .observe(document.getElementById('vista'), { childList: true });

// La testata del telefono (0.63.1, Designer §2.4): nella Home il segno con la
// scritta «LL Italia»; fuori dalla Home il segno solo, poi «Home» e
// «Impostazioni». Lo dice alla CSS l'attributo su <body>.
function segnaPagina() {
  const percorso = (location.hash || '#/').split('?')[0];
  document.body.dataset.home = ['', '#', '#/', '#/home', '#/benvenuto'].includes(percorso) ? 'si' : 'no';
}
window.addEventListener('hashchange', segnaPagina);
segnaPagina();
// Rotellina sui pulsanti che aspettano (0.63.1, G4).
avviaRotelline();

// Una volta all'avvio, senza aspettare e senza insistere (dalla 0.46.0).
chiediMemoriaPersistente();
// C19 (Francesco, 09/12/2026): il codice tecnico degli errori nel title, non a video.
segnaTecnici();

// Chi è questo dispositivo (dalla 0.57.0, specifica identità §5), solo se ha
// una chiave: dalla 0.62.1 all'apertura, al ritorno in primo piano e ogni 2
// minuti. (Il ricontrollo parte qui sotto, dopo la barra.)

avviaRouter(document.getElementById('vista'), { genitoreDi });
mettiIndietro(document.getElementById('vista'));
segnaPagina();

// Barra laterale dei moduli (0.53.0): si disegna sempre, ma si vede solo da 1024 px.
const barra = montaBarraModuli(document.getElementById('barra-moduli'), moduli);
montaLarghezzaBarra(document.querySelector('.guscio'), document.getElementById('barra-moduli'));
// Dalla 0.62.1 (consegna 0.63.0 §9 A): la rilettura all'apertura, al ritorno in
// primo piano e ogni 2 minuti (core/accesso.js). Quando cambia qualcosa si
// ridisegnano barra, home e impostazioni, e anche la pagina del modulo aperto
// se quel modulo è stato acceso o spento: uno acceso compare senza ricaricare,
// uno spento si chiude subito (il server rifiuta comunque le sue richieste).
let visibiliPrima = moduli.map(m => moduloVisibile(m));
avviaRicontrolliAccesso({
  alCambio: () => {
    barra.rileggi();
    const visibiliOra = moduli.map(m => moduloVisibile(m));
    const hash = (location.hash || '#/').split('?')[0];
    const dalModulo = moduli.findIndex(m => hash === `#/${m.id}` || hash.startsWith(`#/${m.id}/`));
    const cambiatoQui = dalModulo >= 0 && visibiliOra[dalModulo] !== visibiliPrima[dalModulo];
    visibiliPrima = visibiliOra;
    if (cambiatoQui || ['', '#/', '#/home', '#/impostazioni'].includes(location.hash) || guardiaRegistrazione(hash)) ridisegnaRotta();
  },
});
// Anche le altre strade che cambiano l'accesso (registrazione, invito,
// gestionale) tengono allineato il confronto.
window.addEventListener('llitalia:accesso', () => { visibiliPrima = moduli.map(m => moduloVisibile(m)); });
// La registrazione appena abilitata: la barra si ridisegna con la persona.
window.addEventListener('llitalia:accesso', () => barra.rileggi());
// Passando i 1024 px la vista in corso si ridisegna nella forma giusta.
// Si ridisegnano solo le pagine che hanno due forme (le dichiara il modulo con
// cambiaConLoSchermo(hash), più la Home) e solo se non c'è una bozza scritta:
// un testo a metà non si perde perché la finestra si è allargata.
alCambioDiSchermo(() => {
  const hash = (location.hash || '#/').split('?')[0];
  const dueForme = hash === '#/' || hash === '#/home'
    || moduli.some(m => typeof m.cambiaConLoSchermo === 'function' && m.cambiaConLoSchermo(hash));
  const bozza = [...document.getElementById('vista').querySelectorAll('textarea, input[type="text"], input:not([type])')]
    .some(campo => campo.value.trim() !== '');
  if (dueForme && !bozza) ridisegnaRotta();
});

// L'altezza VERA della barra in basso (--altezza-barra): con un avviso dentro
// (es. «Scegli il cantiere») la barra è più alta di 86 px, e uno spazio in fondo
// alla pagina stimato a occhio lasciava l'ultimo collegamento sotto la barra.
// Una variabile sola, letta da `.spazio-barra`; la barra la misura il browser.
// Dal 29/12/2026 misura anche la barra della pagina del SAL, che al telefono sta su due o tre righe.
{
  const radiceDoc = document.documentElement;
  let barra = null;
  const misura = new ResizeObserver(() => {
    radiceDoc.style.setProperty('--altezza-barra', `${barra ? Math.ceil(barra.getBoundingClientRect().height) : 0}px`);
  });
  new MutationObserver(() => {
    const nuova = document.querySelector('.barra-comandi, .sal-barra');
    if (nuova === barra) return;
    if (barra) misura.unobserve(barra);
    barra = nuova;
    if (barra) misura.observe(barra);
  }).observe(document.getElementById('vista'), { childList: true, subtree: true });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    let registrazione;
    try {
      registrazione = await navigator.serviceWorker.register('./sw.js');
    } catch (errore) {
      console.warn('Registrazione service worker non riuscita:', errore);
      return;
    }
    // Con utenti in cantiere l'aggiornamento non può dipendere da chi svuota la
    // cache: quando arriva una versione nuova si avvisa e si ricarica su richiesta.
    registrazione.addEventListener('updatefound', () => {
      const nuovo = registrazione.installing;
      if (!nuovo) return;
      nuovo.addEventListener('statechange', () => {
        if (nuovo.state === 'installed' && navigator.serviceWorker.controller) {
          mostraAvvisoAggiornamento();
        }
      });
    });

    // L'avviso qui sopra compare solo se l'aggiornamento arriva MENTRE l'app è
    // aperta. Se invece è sceso prima — app in secondo piano, telefono in
    // tasca — la pagina sta eseguendo il codice vecchio e nessuno glielo ha
    // detto: senza questo controllo l'operatore resta su una versione
    // superata credendo di essere aggiornato. Vale anche quando il service
    // worker cambia sotto i piedi alla pagina già aperta.
    if (await aggiornamentoPronto()) mostraAvvisoAggiornamento();
    navigator.serviceWorker.addEventListener('controllerchange', async () => {
      if (await aggiornamentoPronto()) mostraAvvisoAggiornamento();
    });
  });
}

function mostraAvvisoAggiornamento() {
  if (document.getElementById('avviso-aggiornamento')) return;
  const barra = document.createElement('div');
  barra.id = 'avviso-aggiornamento';
  barra.className = 'barra-aggiornamento';
  barra.innerHTML = `
    <span>Versione aggiornata pronta: tocca Aggiorna per usarla.</span>
    <button type="button">Aggiorna</button>
  `;
  barra.querySelector('button').addEventListener('click', () => location.reload());
  document.body.appendChild(barra);
}

// Rotellina sui pulsanti che aspettano (0.63.1, usabilità, G4; testo e forma
// del Designer, ritorno del 09/12/2026 alle 23:55: «il testo resta, con la
// rotellina accanto, a sinistra del testo»; per chi legge lo schermo «in corso»).
//
// I moduli spengono già il pulsante mentre aspettano la risposta (non si preme
// due volte), ma un pulsante spento non dice che sta lavorando. Qui la shell lo
// riconosce da sola, senza toccare i moduli: un pulsante toccato che subito
// dopo il tocco è spento sta aspettando. Gli si mette `aria-busy`, che disegna
// la rotellina (core/ui.css), e lo si toglie appena si riaccende o sparisce.
const IN_ATTESA = 'aria-busy';

function seguiPulsante(pulsante) {
  pulsante.setAttribute(IN_ATTESA, 'true');
  const osserva = new MutationObserver(() => {
    if (!pulsante.disabled || !pulsante.isConnected) {
      pulsante.removeAttribute(IN_ATTESA);
      osserva.disconnect();
    }
  });
  osserva.observe(pulsante, { attributes: true, attributeFilter: ['disabled'] });
}

function avviaRotelline(radice = document) {
  radice.addEventListener('click', evento => {
    const pulsante = evento.target instanceof Element ? evento.target.closest('button.btn') : null;
    if (!pulsante || pulsante.disabled) return;
    // Il gestore del modulo spegne il pulsante nel suo primo tratto sincrono
    // (prima del primo await): lo si guarda appena dopo.
    setTimeout(() => {
      if (pulsante.isConnected && pulsante.disabled && !pulsante.hasAttribute(IN_ATTESA)) seguiPulsante(pulsante);
    }, 0);
  }, true);
}
