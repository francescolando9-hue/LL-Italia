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
import { pulisciParametri, naviga } from './router.js';
import { registrato } from './accesso.js';
import { indirizzoPonte } from './ponte.js';

// Un dispositivo registrato manda Bolle e Foto dal server dell'app (ponti della
// 0.58.0) e ha dimenticato gli indirizzi dei flow: dalla 0.59.0 nessun QR e
// nessun link li rimette (seguito 0.58.0 §8 punto 2). Testi: Designer.
export const frasePassaDalServer = etichette => `${etichette.join(' e ')} ${etichette.length > 1 ? 'passano' : 'passa'} dal server dell'app: il QR non ${etichette.length > 1 ? 'le' : 'la'} cambia.`;
export const FRASE_LINK_REGISTRATO = cosa => `Questo dispositivo è registrato: ${cosa} passano dal server dell'app. Il link non serve.`;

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
    impostazioni,          // () => impostazioni correnti del modulo
    salva,                 // (dati) => salva le impostazioni del modulo
    normalizzaEndpoint,    // (url) => url con api-version corretta
    extraDaSalvare = {},   // campi da forzare all'applicazione del link
    // Il nome del campo di un SECONDO indirizzo, per un modulo che parla con
    // due flow (Segnalazioni, dalla 0.43.0: uno riceve, uno restituisce
    // l'elenco). Viaggia nel parametro `l`. Foto e Bolle non lo dichiarano, e
    // per loro link e schermate restano esattamente come prima.
    secondoEndpoint = '',
    // Bolle e Foto (dalla 0.59.0): sul dispositivo registrato passano dal
    // server dell'app, e il link non scrive il loro flow. `cosa`: «le bolle».
    passaDalServer = null, // { servizio, cosa, titolo } o null
  } = descrittore;
  // Solo se il ponte ci sarà davvero dopo il link: `ponteDopo` lo dice il QR
  // completo quando porta anche le Segnalazioni (che sostituiscono quelle di
  // oggi); altrimenti (null) vale il ponte che il dispositivo ha adesso. Un
  // registrato senza l'indirizzo delle funzioni non ha altra strada che il
  // flow, e il link deve poterlo rimettere (rilievo del revisore della 0.59.0).
  const lasciaStare = (ponteDopo = null) => Boolean(passaDalServer) && registrato()
    && (ponteDopo === null ? Boolean(indirizzoPonte(passaDalServer.servizio)) : ponteDopo);

  function linkConfigurazione(correnti) {
    const base = `${location.origin}${location.pathname}`;
    const secondo = secondoEndpoint ? `&l=${inBase64Url(correnti[secondoEndpoint] || '')}` : '';
    return `${base}${rotta}/configura?e=${inBase64Url(correnti.endpoint)}&t=${inBase64Url(correnti.token)}${secondo}`;
  }

  // --- Ricezione: applica la configurazione arrivata dal link ---------------

  function vistaConfigura(el, _sotto, parametri) {
    if (lasciaStare()) {
      // Il link non serve e non si applica; non resta nell'indirizzo.
      pulisciParametri();
      el.innerHTML = `
        <section class="scheda" id="link-registrato">
          <h2>${scappaHtml(passaDalServer.titolo)}</h2>
          <p>${scappaHtml(FRASE_LINK_REGISTRATO(passaDalServer.cosa))}</p>
        </section>
        <a class="btn btn-primario" href="${rotta}">Vai a ${scappaHtml(etichettaModulo)}</a>`;
      return;
    }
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

  // --- Invio: un QR solo (dalla 0.49.0) -------------------------------------
  // Francesco, 03/12/2026: «eliminiamo questo triplo qr code assurdo». Il QR
  // che si mostra è uno solo, quello completo (`#/condividi-tutto`, in
  // Impostazioni dell'app). Il vecchio indirizzo del QR di un modulo
  // (`#/bolle/condividi`…) porta lì, senza lasciare traccia nella cronologia.
  // Il link singolo che RICEVE (`#/bolle/configura?e=…&t=…`) resta com'è:
  // quelli già distribuiti continuano a funzionare.
  function vistaCondividi() {
    naviga('#/condividi-tutto', true);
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
    // Vero se su questo dispositivo il QR completo non deve toccare il modulo.
    lasciaStare,
    giaConfigurato: () => Boolean(impostazioni().endpoint),
    stessaDestinazione: ({ endpoint }) => impostazioni().endpoint === endpoint,
  };

  return { linkConfigurazione, vistaConfigura, vistaCondividi, parteCompleta };
}
