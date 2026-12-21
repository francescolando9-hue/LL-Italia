// QR di configurazione completo (dalla 0.46.0, specifica 0.46.0 §7-bis).
//
// Un solo link, e il suo QR, che porta le impostazioni di TUTTI i moduli
// configurati sul telefono che lo genera: chi lo apre si trova pronti Bolle,
// Foto e Segnalazioni insieme. Serve per i telefoni nuovi; chi ha già l'app
// configurata non deve farci niente.
//
// Regole, le stesse dei link dei singoli moduli (`configurazione-link.js`):
//   - i dati viaggiano nell'hash (`#/configura-tutto?c=…`), che il browser non
//     manda al server: non finiscono nei log di GitHub Pages;
//   - il QR vale come una password, e lo si dice sotto il codice;
//   - un modulo che nel link non c'è NON tocca le impostazioni che il telefono
//     ha già per quel modulo;
//   - i link dei singoli moduli restano come sono: quelli già distribuiti
//     continuano a funzionare.
//
// Il contenuto di `c` è un JSON in base64url: `{ v: 1, b: {e, t}, f: {e, t},
// s: {e, t, l} }`. Le chiavi `b`, `f`, `s` le dichiara ciascun modulo nella
// parte `configurazione` del suo descrittore; la shell non conosce i moduli.
import { scappaHtml } from './impostazioni.js';
import { pulisciParametri } from './router.js';
import { inBase64Url, daBase64Url, frasePassaDalServer } from './configurazione-link.js';
import { moduloAcceso } from './accesso.js';

const VERSIONE_LINK = 1;

const parti = moduli => moduli.filter(m => m.configurazione && m.configurazione.chiave);
// Per chi genera il QR (dalla 0.73.0, n. 72): solo i moduli che la persona del dispositivo ha. Su un dispositivo
// non registrato `moduloAcceso` dice sempre sì, come prima.
const partiPersona = moduli => parti(moduli).filter(m => moduloAcceso(m.id));

export function linkCompleto(moduli) {
  const contenuto = { v: VERSIONE_LINK };
  const presenti = [];
  for (const m of partiPersona(moduli)) {
    const dati = m.configurazione.leggi();
    if (!dati) continue;
    contenuto[m.configurazione.chiave] = dati;
    presenti.push(m);
  }
  if (presenti.length === 0) return { link: '', presenti };
  const base = `${location.origin}${location.pathname}`;
  return { link: `${base}#/configura-tutto?c=${inBase64Url(JSON.stringify(contenuto))}`, presenti };
}

// Legge il parametro `c`: per ogni modulo i dati validi, oppure il motivo per
// cui non si applicano. Un link illeggibile dà null.
export function leggiLinkCompleto(moduli, grezzo) {
  let contenuto;
  try {
    contenuto = JSON.parse(daBase64Url(grezzo || ''));
  } catch {
    return null;
  }
  if (!contenuto || typeof contenuto !== 'object' || contenuto.v !== VERSIONE_LINK) return null;
  const voci = [];
  for (const m of parti(moduli)) {
    const chiave = m.configurazione.chiave;
    if (!(chiave in contenuto)) continue;
    const dati = m.configurazione.valida(contenuto[chiave]);
    voci.push({ modulo: m, dati });
  }
  return voci;
}

function mascherato(token) {
  return token.length > 6 ? `${'•'.repeat(token.length - 4)}${token.slice(-4)}` : '••••';
}

function dominio(url) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

// --- Ricezione ------------------------------------------------------------------

export function vistaConfiguraTutto(el, moduli, parametri) {
  const voci = leggiLinkCompleto(moduli, parametri.get('c'));
  // Dalla 0.59.0, su un dispositivo registrato Bolle e Foto passano dal server
  // dell'app: il QR non scrive il loro flow (`lasciaStare` del modulo).
  // Il ponte arriva anche con lo stesso QR, se porta l'elenco delle
  // segnalazioni (l'indirizzo delle funzioni).
  const s = (voci || []).find(v => v.modulo.configurazione.chiave === 's' && v.dati);
  const ponteDopo = s ? /\/segnalazioni-elenco\/?(\?|$)/.test(String(s.dati.secondo || '')) : null;
  const lasciate = (voci || []).filter(v => v.modulo.configurazione.lasciaStare && v.modulo.configurazione.lasciaStare(ponteDopo));
  const valide = (voci || []).filter(v => v.dati && !lasciate.includes(v));
  const rigaLasciate = lasciate.length > 0
    ? `<p class="tenue" id="qr-registrato">${scappaHtml(frasePassaDalServer(lasciate.map(v => v.modulo.configurazione.etichetta)))}</p>`
    : '';
  if (voci && valide.length === 0 && lasciate.length > 0) {
    pulisciParametri();
    el.innerHTML = `
      <section class="scheda" id="configura-tutto">
        <h2>Niente da configurare</h2>
        ${rigaLasciate}
      </section>
      <a class="btn btn-primario" href="#/">Vai all'app</a>`;
    return;
  }
  if (!voci || valide.length === 0) {
    el.innerHTML = `
      <section class="scheda">
        <h2>Configurazione non valida</h2>
        <p>Questo link non contiene una configurazione leggibile. Chiedi che te ne venga mostrato uno nuovo, oppure configura i moduli uno per uno dalle loro impostazioni.</p>
      </section>
      <a class="btn btn-secondario" href="#/">Vai all'app</a>`;
    return;
  }
  const scartate = voci.filter(v => !v.dati && !lasciate.includes(v));
  const sostituite = valide.filter(v => v.modulo.configurazione.giaConfigurato() && !v.modulo.configurazione.stessaDestinazione(v.dati));
  const assenti = parti(moduli).filter(m => !voci.some(v => v.modulo === m));
  el.innerHTML = `
    <section class="scheda" id="configura-tutto">
      <h2>Configura questo telefono</h2>
      <p>Il link contiene gli indirizzi e i codici di accesso dei moduli qui sotto. Applicandolo, questo telefono potrà usarli tutti.</p>
      <dl class="info-elenco" id="moduli-nel-link">
        ${valide.map(v => `<dt>${scappaHtml(v.modulo.configurazione.etichetta)}</dt><dd>${scappaHtml(dominio(v.dati.endpoint))} · ${scappaHtml(mascherato(v.dati.token))}</dd>`).join('')}
      </dl>
      ${rigaLasciate}
      ${scartate.length > 0 ? `<p class="avviso avviso-attenzione">Dati incompleti per ${scartate.map(v => scappaHtml(v.modulo.configurazione.etichetta)).join(', ')}: quel modulo resta com'è.</p>` : ''}
      ${assenti.length > 0 ? `<p class="tenue">Non nel link, e quindi lasciati come sono: ${assenti.map(m => scappaHtml(m.configurazione.etichetta)).join(', ')}.</p>` : ''}
      ${sostituite.length > 0 ? `<p class="avviso avviso-attenzione">Questo telefono era già configurato con una destinazione diversa per ${sostituite.map(v => scappaHtml(v.modulo.configurazione.etichetta)).join(', ')}: applicando, quella precedente viene sostituita.</p>` : ''}
      <button id="applica" class="btn btn-primario" type="button">Applica configurazione</button>
      <a class="btn btn-secondario" href="#/">Annulla</a>
    </section>`;
  el.querySelector('#applica').addEventListener('click', () => {
    for (const v of valide) v.modulo.configurazione.applica(v.dati);
    // Il link non deve restare nell'indirizzo né nella cronologia del browser.
    pulisciParametri();
    el.innerHTML = `
      <section class="scheda">
        <h2>Telefono configurato</h2>
        <p>Configurati: ${valide.map(v => scappaHtml(v.modulo.configurazione.etichetta)).join(', ')}.</p>
      </section>
      <a class="btn btn-primario" href="#/">Vai all'app</a>`;
  });
}

// --- Invio ----------------------------------------------------------------------

export async function vistaCondividiTutto(el, moduli) {
  const { link, presenti } = linkCompleto(moduli);
  if (!link) {
    el.innerHTML = `
      <section class="scheda">
        <h2>Niente da condividere</h2>
        <p>Su questo telefono nessun modulo è configurato: configurali dalle loro impostazioni, poi potrai passarli agli altri da qui.</p>
      </section>
      <a class="btn btn-secondario" href="#/impostazioni">Torna alle impostazioni</a>`;
    return;
  }
  const mancanti = partiPersona(moduli).filter(m => !presenti.includes(m));
  el.innerHTML = `
    <section class="scheda" id="condividi-tutto">
      <h2>QR di configurazione completo</h2>
      <p>Fai inquadrare questo codice con la fotocamera di un telefono nuovo: si apre l'app con questi moduli già pronti.</p>
      <p id="moduli-nel-qr"><strong>${presenti.map(m => scappaHtml(m.configurazione.etichetta)).join(', ')}</strong></p>
      ${mancanti.length > 0 ? `<p class="tenue">Non configurati qui, e quindi non nel codice: ${mancanti.map(m => scappaHtml(m.configurazione.etichetta)).join(', ')}.</p>` : ''}
      <div id="qr" class="qr-configurazione"><p class="tenue">Generazione del codice&hellip;</p></div>
      <p class="avviso avviso-attenzione">Questo codice contiene i codici di accesso di tutti i moduli: vale come una password. Mostralo solo a chi deve usare l'app e non appenderlo in bacheca.</p>
      <p class="tenue">Chi ha già l'app configurata non deve usarlo.</p>
      <button id="copia-link" class="btn btn-secondario" type="button">Copia il link</button>
      <p id="esito-copia" class="tenue"></p>
    </section>
    <a class="btn btn-secondario" href="#/impostazioni">Torna alle impostazioni</a>`;

  el.querySelector('#copia-link').addEventListener('click', async () => {
    const esito = el.querySelector('#esito-copia');
    try {
      await navigator.clipboard.writeText(link);
      esito.textContent = 'Link copiato. Mandalo per messaggio diretto, non in un gruppo.';
    } catch {
      esito.textContent = 'Copia non riuscita: usa il codice qui sopra.';
    }
  });

  const contenitore = el.querySelector('#qr');
  try {
    const { default: qrcode } = await import('./vendor/qrcode.mjs');
    const codice = qrcode(0, 'L');
    codice.addData(link);
    codice.make();
    contenitore.innerHTML = codice.createSvgTag({ cellSize: 3, margin: 12, scalable: true });
  } catch {
    contenitore.innerHTML = navigator.onLine
      ? '<p class="avviso avviso-errore">Codice non generabile su questo telefono: usa il pulsante «Copia il link» qui sotto.</p>'
      : '<p class="avviso avviso-attenzione">Senza rete il codice non si disegna. Riprova dove c\'è campo, oppure usa «Copia il link» qui sotto.</p>';
  }
}
