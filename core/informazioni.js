// Pagina Informazioni: cosa serve al supporto quando un operatore chiama dal
// cantiere — versione in uso, stato offline, spazio, numeri delle code.
//
// I numeri li dichiara **ogni modulo**, con `stato()` nel proprio descrittore.
// Prima li leggeva la shell, importando direttamente la coda del modulo Bolle:
// due conseguenze, entrambe cattive. La shell dipendeva da un modulo, cioè
// esattamente quello che l'architettura vieta; e con due moduli in uso la
// pagina mostrava solo i numeri delle bolle — un telefono con tre foto ferme
// in errore compariva al supporto come «0 in errore», proprio nella pagina che
// esiste per capire cosa è bloccato.
import { impostazioniApp, scappaHtml } from './impostazioni.js';
import { versioneApp, versioneInstallata, aggiornamentoPronto, VERSIONE_CODICE } from './versione.js';
import { diagnosticaFotocamera } from './fotocamera.js';
import { datiProtetti } from './memoria-persistente.js';
import { leggiIdDispositivo } from './dispositivo.js';
import { paroleInCoda } from './coda-invio.js';

// Un valore che non entra in metà riga (la colonna di destra) va sotto il nome,
// a tutta riga e a sinistra: non a destra spezzato in tre righe (Designer, 0.51.0).
const LUNGHEZZA_A_DESTRA = 14;
const dd = valore => {
  const testo = String(valore);
  return `<dd${testo.length > LUNGHEZZA_A_DESTRA ? ' class="valore-lungo"' : ''}>${scappaHtml(testo)}</dd>`;
};

// «Funzionamento offline», una frase per caso (prova a occhi nuovi, rilievo 15:
// «riapri una seconda volta» restava anche dopo molte riaperture, perché le
// cause sono diverse e riaprire ne risolve una sola).
export const FRASI_OFFLINE = {
  attivo: 'Attivo: l\'app funziona anche senza rete',
  non_supportato: 'Non disponibile: questo browser non lo consente',
  scavalcato: 'Installato, ma non in uso in questa pagina: ricaricala con un tocco normale, non con la ricarica forzata',
  in_installazione: 'Non ancora attivo: riapri l\'app una seconda volta',
};
export async function casoOffline(nav = navigator) {
  if (!('serviceWorker' in nav)) return 'non_supportato';
  if (nav.serviceWorker.controller) return 'attivo';
  const reg = await Promise.resolve(nav.serviceWorker.getRegistration()).catch(() => null);
  return reg && reg.active ? 'scavalcato' : 'in_installazione';
}

export async function vistaInformazioni(el, moduli = []) {
  el.innerHTML = '<section class="scheda"><h2>Informazioni</h2><p class="tenue">Lettura in corso&hellip;</p></section>';

  const conStato = moduli.filter(m => typeof m.stato === 'function');
  const [versione, installata, spazio, protetti, identificativo, stati] = await Promise.all([
    versioneApp(),
    versioneInstallata(),
    spazioUsato(),
    datiProtetti(),
    // Dalla 0.49.0 l'identificativo sta qui e non più in Impostazioni
    // (revisione grafica, proposta 12): serve al supporto, non all'operatore.
    // Solo lettura: aprire Informazioni non crea l'identificativo (lo crea il
    // primo invio). Collaudo 38: prima e dopo l'aggiornamento, dati uguali.
    leggiIdDispositivo().then(id => id || 'non ancora assegnato').catch(() => 'non disponibile'),
    // Un modulo che non risponde non deve lasciare la pagina in caricamento:
    // al supporto serve il resto dei dati, e serve vedere che quel modulo non
    // ha risposto.
    Promise.all(conStato.map(m => Promise.resolve()
      .then(() => m.stato())
      .catch(() => null))),
  ]);

  const offline = FRASI_OFFLINE[await casoOffline()];

  const schedeModuli = conStato.map((modulo, indice) => {
    const stato = stati[indice];
    const titolo = scappaHtml(modulo.titolo || modulo.id);
    if (!stato) {
      return `
        <section class="scheda">
          <h2>${titolo}</h2>
          <p class="avviso avviso-attenzione">Numeri non leggibili su questo dispositivo: apri il modulo e riprova.</p>
        </section>`;
    }
    const extra = (stato.righe || [])
      .map(([etichetta, valore]) => `<dt>${scappaHtml(etichetta)}</dt>${dd(valore)}`)
      .join('');
    // Il numero in errore è quello per cui si telefona: va marcato, non
    // annegato fra gli altri.
    const errore = stato.inErrore > 0
      ? `<dd class="valore-errore">${stato.inErrore} in errore</dd>`
      : dd('nessuna in errore');
    return `
      <section class="scheda">
        <h2>${titolo}</h2>
        <dl class="info-elenco">
          <dt>Da inviare (non ancora confermate)</dt><dd>${stato.bozze}</dd>
          <dt>${paroleInCoda()}</dt><dd>${stato.inAttesa}</dd>
          <dt>Bloccate</dt>${errore}
          <dt>Oggi</dt>${dd(stato.oggiTesto
            // Un modulo che non scatta foto (Segnalazioni, dalla 0.43.0) dice
            // i suoi numeri di oggi con le sue parole.
            ? stato.oggiTesto
            : `${(stato.oggi || {}).scattate || 0} scattate, ${(stato.oggi || {}).inviate || 0} inviate`)}
          ${extra}
        </dl>
      </section>`;
  }).join('');

  // L'azzeramento dei contatori lo dichiara il modulo che ne ha bisogno, con i
  // propri testi: la shell non sa cosa significhi «bolla annullata dall'ufficio».
  const conAzzeramento = moduli.filter(m => m.azzeraGiorno && typeof m.azzeraGiorno.esegui === 'function');
  const schedeAzzeramento = conAzzeramento.map(modulo => {
    const stato = stati[conStato.indexOf(modulo)] || {};
    const oggi = stato.oggi || { scattate: 0, inviate: 0 };
    const id = scappaHtml(modulo.id);
    return `
      <section class="scheda">
        <h2>${scappaHtml(modulo.azzeraGiorno.titolo)}</h2>
        ${(modulo.azzeraGiorno.spiegazione || []).map(t => `<p class="tenue">${t}</p>`).join('')}
        <button id="azzera-${id}" class="btn btn-secondario">Azzera i contatori di oggi</button>
        <div id="conferma-${id}" class="avviso avviso-attenzione nascosto">
          <p><strong>Confermi?</strong> I contatori di oggi (${oggi.scattate} scattate, ${oggi.inviate} inviate) ripartono da zero.</p>
          <div class="azioni-riga">
            <button id="annulla-${id}" class="btn btn-secondario">Annulla</button>
            <button id="conferma-azzera-${id}" class="btn btn-primario">Sì, azzera</button>
          </div>
        </div>
        <p id="esito-${id}" class="tenue"></p>
      </section>`;
  }).join('');

  el.innerHTML = `
    <section class="scheda">
      <h2>Informazioni</h2>
      <dl class="info-elenco">
        <dt>Versione in uso</dt><dd>${versione}</dd>${installata && installata !== versione
          ? `<dt>Versione pronta</dt><dd class="valore-lungo">${installata} — <strong>chiudi e riapri l'app</strong>, o tocca Aggiorna nella barra in alto: finché non lo fai sta girando la ${versione}</dd>`
          : ''}
        <dt>Operatore</dt>${dd(impostazioniApp.autore || '—')}
        <dt>Funzionamento offline</dt>${dd(offline)}
        <dt>Rete in questo momento</dt><dd>${navigator.onLine ? 'connesso' : 'assente'}</dd>
        <dt>Spazio usato sul dispositivo</dt>${dd(spazio)}
        <dt>Dati protetti</dt><dd id="dati-protetti">${protetti ? 'sì' : 'no'}</dd>
        <dt>Fotocamera in-app</dt>${dd(descriviFotocamera(diagnosticaFotocamera()))}
        <dt>Identificativo del dispositivo</dt><dd class="valore-codice" id="id-dispositivo">${scappaHtml(identificativo)}</dd>
      </dl>
      <p class="aiuto tenue">L'identificativo non cambia se correggi il nome: l'ufficio lo usa per ricondurre a questo dispositivo la numerazione degli invii. Per un riscontro a voce bastano le prime cifre.</p>
      <button id="copia-dispositivo" class="btn btn-secondario" type="button"${identificativo === 'non disponibile' || identificativo === 'non ancora assegnato' ? ' disabled' : ''}>Copia identificativo</button>
      <button id="cerca-aggiornamenti" class="btn btn-secondario">Cerca aggiornamenti</button>
      <p id="esito-aggiornamento" class="tenue"></p>
    </section>
    ${schedeModuli}
    ${schedeAzzeramento}
    <a class="btn btn-secondario" href="#/">Torna all'app</a>
  `;

  // Due passaggi, non uno: il pulsante sta in una pagina secondaria e chiede
  // conferma, così non si preme per sbaglio con i guanti.
  conAzzeramento.forEach(modulo => {
    const riquadro = el.querySelector(`#conferma-${modulo.id}`);
    const esito = el.querySelector(`#esito-${modulo.id}`);
    el.querySelector(`#azzera-${modulo.id}`).addEventListener('click', () => {
      riquadro.classList.remove('nascosto');
      esito.textContent = '';
    });
    el.querySelector(`#annulla-${modulo.id}`).addEventListener('click', () => {
      riquadro.classList.add('nascosto');
    });
    el.querySelector(`#conferma-azzera-${modulo.id}`).addEventListener('click', async () => {
      riquadro.classList.add('nascosto');
      try {
        esito.textContent = await modulo.azzeraGiorno.esegui();
      } catch {
        esito.textContent = 'Azzeramento non riuscito: riapri il modulo e riprova.';
      }
    });
  });

  const bottoneCopia = el.querySelector('#copia-dispositivo');
  bottoneCopia.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(identificativo);
      bottoneCopia.textContent = 'Copiato';
    } catch {
      // Senza permesso per gli appunti si seleziona il testo: si copia a mano.
      const selezione = window.getSelection();
      const intervallo = document.createRange();
      intervallo.selectNodeContents(el.querySelector('#id-dispositivo'));
      selezione.removeAllRanges();
      selezione.addRange(intervallo);
      bottoneCopia.textContent = 'Copia col dito';
    }
    setTimeout(() => { bottoneCopia.textContent = 'Copia identificativo'; }, 2000);
  });

  el.querySelector('#cerca-aggiornamenti').addEventListener('click', async () => {
    const esito = el.querySelector('#esito-aggiornamento');
    esito.textContent = 'Controllo in corso…';
    if (!('serviceWorker' in navigator)) {
      esito.textContent = 'Aggiornamento non disponibile su questo browser.';
      return;
    }
    try {
      const registrazione = await navigator.serviceWorker.getRegistration();
      if (registrazione) await registrazione.update();
      // L'esito, non la regola (dalla 0.62.0, prova a occhi nuovi, rilievo 14):
      // una versione nuova che sta scendendo o aspetta, oppure niente di nuovo.
      const nuova = Boolean(registrazione && (registrazione.installing || registrazione.waiting)) || await aggiornamentoPronto();
      esito.textContent = nuova
        ? 'C\'è una versione nuova: tocca «Aggiorna» nell\'avviso in alto per usarla.'
        : `Sei aggiornato: questa è l'ultima versione (${VERSIONE_CODICE}).`;
      esito.dataset.esito = nuova ? 'nuova' : 'aggiornato';
    } catch {
      esito.textContent = 'Controllo non riuscito: riprova quando hai rete.';
    }
  });
}

async function spazioUsato() {
  if (!navigator.storage || !navigator.storage.estimate) return 'non disponibile';
  try {
    const { usage } = await navigator.storage.estimate();
    if (!usage) return 'meno di 1 MB';
    return `${(usage / 1048576).toFixed(1)} MB`;
  } catch {
    return 'non disponibile';
  }
}

// Quale obiettivo l'app ha aperto l'ultima volta, e perché. È la risposta
// alla domanda «ma sul tuo telefono che fotocamera prende?» senza doverla
// fare all'operatore: le etichette variano per produttore e lingua, e qui si
// leggono così come il telefono le dichiara.
function descriviFotocamera(diagnostica) {
  if (!diagnostica) return 'non ancora aperta su questo dispositivo';
  const quando = diagnostica.quando ? new Date(diagnostica.quando) : null;
  const ora = quando && !Number.isNaN(quando.getTime())
    ? ` (${quando.toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })})`
    : '';
  const rilevate = (diagnostica.rilevate || []).length
    ? ` Rilevate: ${diagnostica.rilevate.map(scappaHtml).join(' · ')}.`
    : '';
  const zoom = diagnostica.zoom ? ` Zoom ${scappaHtml(diagnostica.zoom)}.` : '';
  return `<strong>${scappaHtml(diagnostica.inUso || '—')}</strong> — ${scappaHtml(diagnostica.esito || '')}${ora}.${rilevate}${zoom}`;
}
