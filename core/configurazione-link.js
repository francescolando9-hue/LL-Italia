// Configurazione trasferibile, condivisa da tutti i moduli.
//
// Un dispositivo già configurato genera un link (e il suo QR) che ne configura
// un altro. Evita di dettare a voce un URL firmato di quattrocento caratteri su
// ogni telefono di cantiere: sulle bolle una copia manuale è già costata un'ora
// di diagnosi — una lettera cambiata nel nome di un parametro e un carattere
// perso dalla firma.
//
// I dati viaggiano DENTRO l'hash dell'indirizzo, che il browser non invia al
// server: non finiscono nei log di GitHub Pages. Restano però un segreto in
// mano a chi riceve il link: va consegnato come si consegna una password.
//
// Sta nella shell perché il meccanismo è identico per ogni modulo e cambiano
// solo i testi: due copie divergerebbero, e la copia rimasta indietro sarebbe
// quella che perde un carattere della firma senza dirlo.
import { scappaHtml } from './impostazioni.js';
import { pulisciParametri } from './router.js';

export function inBase64Url(testo) {
  return btoa(unescape(encodeURIComponent(testo)))
    .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export function daBase64Url(testo) {
  const normale = String(testo).replaceAll('-', '+').replaceAll('_', '/');
  const riempito = normale + '='.repeat((4 - (normale.length % 4)) % 4);
  return decodeURIComponent(escape(atob(riempito)));
}

// `descrittore` porta ciò che cambia da modulo a modulo: dove tornare, come si
// leggono e si salvano le impostazioni, e le frasi da mostrare all'operatore.
export function configurazioneTrasferibile(descrittore) {
  const {
    rotta,                 // es. '#/foto'
    etichettaModulo,       // es. 'Foto cantiere', per i pulsanti di ritorno
    frasePresentazione,    // cosa contiene il link e cosa abilita
    fraseFatto,            // cosa può fare l'operatore appena configurato
    fraseAvvisoQr,         // il promemoria che il QR vale come una password
    impostazioni,          // () => impostazioni correnti del modulo
    salva,                 // (dati) => salva le impostazioni del modulo
    normalizzaEndpoint,    // (url) => url con api-version corretta
    extraDaSalvare = {},   // campi da forzare all'applicazione del link
    // Il nome del campo di un SECONDO indirizzo, per un modulo che parla con
    // due flow (Segnalazioni, dalla 0.43.0: uno riceve, uno restituisce
    // l'elenco). Viaggia nel parametro `l`. Foto e Bolle non lo dichiarano, e
    // per loro link e schermate restano esattamente come prima.
    secondoEndpoint = '',
  } = descrittore;

  function linkConfigurazione(correnti) {
    const base = `${location.origin}${location.pathname}`;
    const secondo = secondoEndpoint ? `&l=${inBase64Url(correnti[secondoEndpoint] || '')}` : '';
    return `${base}${rotta}/configura?e=${inBase64Url(correnti.endpoint)}&t=${inBase64Url(correnti.token)}${secondo}`;
  }

  // --- Ricezione: applica la configurazione arrivata dal link ---------------

  function vistaConfigura(el, _sotto, parametri) {
    let endpoint = '';
    let token = '';
    let secondo = '';
    try {
      endpoint = normalizzaEndpoint(daBase64Url(parametri.get('e') || ''));
      token = daBase64Url(parametri.get('t') || '');
      if (secondoEndpoint) secondo = normalizzaEndpoint(daBase64Url(parametri.get('l') || ''));
    } catch {
      endpoint = '';
    }

    // Un link a cui manca il secondo indirizzo configurerebbe un telefono a
    // metà: manda, ma non vede niente. Meglio dirlo subito.
    if (!endpoint || !token || (secondoEndpoint && !secondo)) {
      el.innerHTML = `
        <section class="scheda">
          <h2>Configurazione non valida</h2>
          <p>Questo link non contiene una configurazione leggibile. Chiedi che te ne venga inviato uno nuovo, oppure inserisci i dati a mano dalle impostazioni.</p>
        </section>
        <a class="btn btn-secondario" href="${rotta}">Vai a ${scappaHtml(etichettaModulo)}</a>
      `;
      return;
    }

    let dominio = endpoint;
    try {
      dominio = new URL(endpoint).host;
    } catch {
      // se l'URL non è interpretabile si mostra il testo così com'è
    }
    const tokenMascherato = token.length > 6
      ? `${'•'.repeat(token.length - 4)}${token.slice(-4)}`
      : '••••';
    const attuali = impostazioni();

    el.innerHTML = `
      <section class="scheda">
        <h2>Configura questo telefono</h2>
        <p>${frasePresentazione}</p>
        <dl class="info-elenco">
          <dt>Destinazione</dt><dd>${scappaHtml(dominio)}</dd>
          <dt>Codice di accesso</dt><dd>${scappaHtml(tokenMascherato)}</dd>
        </dl>
        ${attuali.endpoint && attuali.endpoint !== endpoint
          ? '<p class="avviso avviso-attenzione">Questo telefono era già configurato con una destinazione diversa: applicando, quella precedente viene sostituita.</p>'
          : ''}
        <button id="applica" class="btn btn-primario">Applica configurazione</button>
        <a class="btn btn-secondario" href="${rotta}">Annulla</a>
      </section>
    `;

    el.querySelector('#applica').addEventListener('click', () => {
      salva({ endpoint, token, ...(secondoEndpoint ? { [secondoEndpoint]: secondo } : {}), ...extraDaSalvare });
      // Il link non deve restare nell'indirizzo né nella cronologia del browser.
      pulisciParametri();
      el.innerHTML = `
        <section class="scheda">
          <h2>Telefono configurato</h2>
          <p>${fraseFatto}</p>
        </section>
        <a class="btn btn-primario" href="${rotta}">Vai a ${scappaHtml(etichettaModulo)}</a>
      `;
    });
  }

  // --- Invio: mostra link e QR da far inquadrare ---------------------------

  async function vistaCondividi(el) {
    const correnti = impostazioni();
    if (!correnti.endpoint || (secondoEndpoint && !correnti[secondoEndpoint])) {
      el.innerHTML = `
        <section class="scheda">
          <h2>Niente da condividere</h2>
          <p>Questo telefono non è ancora configurato: inserisci indirizzo e codice nelle impostazioni, poi potrai passarli agli altri da qui.</p>
        </section>
        <a class="btn btn-secondario" href="${rotta}/impostazioni">Impostazioni del modulo</a>
      `;
      return;
    }

    const link = linkConfigurazione(correnti);
    el.innerHTML = `
      <section class="scheda">
        <h2>Configura un altro telefono</h2>
        <p>Fai inquadrare questo codice con la fotocamera dell'altro telefono: si apre l'app già pronta, senza digitare nulla.</p>
        <div id="qr" class="qr-configurazione"><p class="tenue">Generazione del codice&hellip;</p></div>
        <p class="avviso avviso-attenzione">${fraseAvvisoQr}</p>
        <button id="copia-link" class="btn btn-secondario">Copia il link</button>
        <p id="esito-copia" class="tenue"></p>
      </section>
      <a class="btn btn-secondario" href="${rotta}">Torna a ${scappaHtml(etichettaModulo)}</a>
    `;

    el.querySelector('#copia-link').addEventListener('click', async () => {
      const esito = el.querySelector('#esito-copia');
      try {
        await navigator.clipboard.writeText(link);
        esito.textContent = 'Link copiato. Mandalo per messaggio diretto, non in un gruppo.';
      } catch {
        esito.textContent = 'Copia non riuscita: usa il codice qui sopra.';
      }
    });

    // Il generatore di QR si carica solo qui: non pesa sull'avvio dell'app.
    const contenitore = el.querySelector('#qr');
    try {
      const { default: qrcode } = await import('./vendor/qrcode.mjs');
      // Correzione errori 'L': il link è lungo, e un livello più alto
      // richiederebbe una griglia più fitta, più difficile da inquadrare.
      const codice = qrcode(0, 'L');
      codice.addData(link);
      codice.make();
      contenitore.innerHTML = codice.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
    } catch {
      // Dire «non generabile su questo dispositivo» dava la colpa al telefono.
      // La causa vera è quasi sempre un'altra, e cambia cosa fare.
      contenitore.innerHTML = navigator.onLine
        ? '<p class="avviso avviso-errore">Codice non generabile su questo telefono: usa il pulsante «Copia il link» qui sotto.</p>'
        : '<p class="avviso avviso-attenzione">Senza rete il codice non si disegna. Riprova dove c\'è campo, oppure usa «Copia il link» qui sotto.</p>';
    }
  }

  // --- La parte di questo modulo nel QR completo (dalla 0.46.0) --------------
  // Specifica 0.46.0 §7-bis: un solo link che porta le impostazioni di tutti
  // i moduli configurati sul telefono che lo genera. Il meccanismo è in
  // `core/configurazione-completa.js`; qui ogni modulo dice come si leggono,
  // si controllano e si applicano i SUOI dati, con le stesse regole del suo
  // link singolo: endpoint e token obbligatori, il secondo indirizzo se il
  // modulo ne ha uno, gli stessi campi forzati all'applicazione.
  const parteCompleta = {
    rotta,
    etichetta: etichettaModulo,
    // I dati da mettere nel link, o null se il modulo qui non è configurato.
    leggi() {
      const correnti = impostazioni();
      if (!correnti.endpoint || !correnti.token) return null;
      if (secondoEndpoint && !correnti[secondoEndpoint]) return null;
      const dati = { e: correnti.endpoint, t: correnti.token };
      if (secondoEndpoint) dati.l = correnti[secondoEndpoint];
      return dati;
    },
    // I dati arrivati dal link, normalizzati; null se non bastano.
    valida(dati) {
      if (!dati || typeof dati !== 'object') return null;
      try {
        const endpoint = normalizzaEndpoint(String(dati.e || ''));
        const token = String(dati.t || '');
        const secondo = secondoEndpoint ? normalizzaEndpoint(String(dati.l || '')) : '';
        if (!endpoint || !token || (secondoEndpoint && !secondo)) return null;
        return { endpoint, token, secondo };
      } catch {
        return null;
      }
    },
    applica({ endpoint, token, secondo }) {
      salva({ endpoint, token, ...(secondoEndpoint ? { [secondoEndpoint]: secondo } : {}), ...extraDaSalvare });
    },
    giaConfigurato: () => Boolean(impostazioni().endpoint),
    stessaDestinazione: ({ endpoint }) => impostazioni().endpoint === endpoint,
  };

  return { linkConfigurazione, vistaConfigura, vistaCondividi, parteCompleta };
}
