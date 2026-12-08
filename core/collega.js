// «Collega questo dispositivo» (dalla 0.62.0, momento 2 della prova a occhi
// nuovi; percorso deciso da Francesco l'08/12/2026, forma del Designer delle
// 22:26 in `AppRitornoFormaMomenti2e8DaGrafica…`).
//
// Un solo ingresso per un dispositivo non registrato: da Impostazioni,
// «Collega questo dispositivo» apre questa pagina (titolo di pagina, riga A1 del
// Designer), con i tre passi, il campo dove si incolla il link d'invito e
// «Collega», l'unico pieno della pagina (funziona da PC, che non inquadra un
// QR), «Inquadra il QR dell'invito» solo dove c'è la fotocamera, e la riga «Non
// hai un invito? Chiedi la registrazione» che porta alla registrazione col
// codice di oggi. Il link incollato porta alla pagina `#/invito` di sempre:
// stesso controllo del server, nessuna regola nuova.
//
// Le parole sono proposte (del Designer e nostre): le decide Francesco.
import { scappaHtml } from './impostazioni.js';
import { naviga } from './router.js';
import { tipoDispositivo, registrato, soloRegistratiAcceso } from './accesso.js';
import { assicuraStileIdentita } from './registrazione.js';

export const ROTTA_COLLEGA = '#/collega';
// Lo stesso valore di ROTTA_INVITO (core/invito.js) e di ROTTA_REGISTRAZIONE
// (core/registrazione.js): scritti qui per non fare un giro di import.
const ROTTA_INVITO = '#/invito';
export const ROTTA_REGISTRAZIONE_QUI = '#/registrazione';

export function vistaCollega(el) {
  assicuraStileIdentita();
  if (registrato()) { naviga('#/impostazioni', true); return; }
  const torna = soloRegistratiAcceso() ? '' : '<a class="btn btn-secondario" id="torna-impostazioni" href="#/impostazioni">Torna alle impostazioni</a>';
  el.innerHTML = `${htmlCollega()}${torna}`;
  collegaCollega(el);
}

const SEGRETO = /^[A-Za-z0-9_-]{43}$/;
export const FRASE_NON_E_UN_INVITO = 'Questo non è un link d\'invito: copialo di nuovo dal messaggio, per intero.';
export const FRASE_QR_NON_INVITO = 'Questo QR non è un invito: inquadra quello che ti ha mandato chi amministra l\'app.';
export const FRASE_QR_NON_DISPONIBILE = 'Fotocamera o lettore dei QR non disponibili: incolla il link.';

// I parametri dell'invito da un testo incollato (il link intero, o la sola
// parte dopo `#/invito?`), o null se non è un invito.
export function parametriInvito(testo) {
  const t = String(testo || '').trim();
  const dove = t.indexOf(`${ROTTA_INVITO}?`);
  if (dove < 0) return null;
  const p = new URLSearchParams(t.slice(dove + ROTTA_INVITO.length + 1));
  return SEGRETO.test(p.get('i') || '') ? p : null;
}

// Il lettore dei QR c'è solo su un telefono col lettore del browser.
function conFotocamera() {
  return tipoDispositivo() === 'telefono' && 'BarcodeDetector' in window
    && Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

export function htmlCollega() {
  return `
    <section class="scheda" id="collega">
      <h2>Collega questo dispositivo</h2>
      <ol class="collega-passi">
        <li>Chiedi un invito a chi amministra l'app.</li>
        <li>Incollalo qui sotto, o aprilo da questo dispositivo.</li>
        <li>Dai un nome al dispositivo.</li>
      </ol>
      <div class="campo">
        <label for="collega-link">Incolla il link d'invito</label>
        <input id="collega-link" class="collega-campo" type="url" inputmode="url" autocomplete="off" spellcheck="false" aria-describedby="collega-errore">
        <div id="collega-errore" aria-live="polite"></div>
      </div>
      <button class="btn btn-primario collega-pulsante" id="collega-vai" type="button">Collega</button>
      ${conFotocamera() ? `<button class="btn btn-secondario collega-pulsante" id="collega-qr" type="button">&#128247; Inquadra il QR dell'invito</button>
      <div id="collega-lettore" class="nascosto"><video id="collega-video" playsinline muted></video>
        <button class="btn btn-secondario" id="collega-chiudi-lettore" type="button">Chiudi la fotocamera</button></div>` : ''}
      <a class="collega-riga" id="vai-registrazione" href="${ROTTA_REGISTRAZIONE_QUI}"><span>Non hai un invito? Chiedi la registrazione</span><span aria-hidden="true">&rsaquo;</span></a>
    </section>`;
}

export function collegaCollega(el) {
  const campo = el.querySelector('#collega-link');
  const errore = el.querySelector('#collega-errore');
  if (!campo) return;
  const dici = frase => {
    errore.innerHTML = frase ? `<p class="collega-errore-testo">${scappaHtml(frase)}</p>` : '';
    campo.classList.toggle('in-errore', Boolean(frase));
  };
  const apri = (testo, frase) => {
    const p = parametriInvito(testo);
    if (!p) { dici(frase); return; }
    dici('');
    naviga(`${ROTTA_INVITO}?${p.toString()}`);
  };
  campo.addEventListener('input', () => dici(''));
  el.querySelector('#collega-vai').addEventListener('click', () => apri(campo.value, FRASE_NON_E_UN_INVITO));
  campo.addEventListener('keydown', e => { if (e.key === 'Enter') apri(campo.value, FRASE_NON_E_UN_INVITO); });

  const qr = el.querySelector('#collega-qr');
  if (!qr) return;
  let flusso = null;
  let attivo = false;
  const chiudi = () => {
    attivo = false;
    if (flusso) for (const t of flusso.getTracks()) t.stop();
    flusso = null;
    el.querySelector('#collega-lettore').classList.add('nascosto');
  };
  el.querySelector('#collega-chiudi-lettore').addEventListener('click', chiudi);
  qr.addEventListener('click', async () => {
    dici('');
    let lettore;
    try {
      const formati = await window.BarcodeDetector.getSupportedFormats();
      if (!formati.includes('qr_code')) throw new Error('qr_code non supportato');
      lettore = new window.BarcodeDetector({ formats: ['qr_code'] });
      flusso = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch {
      dici(FRASE_QR_NON_DISPONIBILE);
      return;
    }
    const video = el.querySelector('#collega-video');
    video.srcObject = flusso;
    el.querySelector('#collega-lettore').classList.remove('nascosto');
    await video.play().catch(() => {});
    attivo = true;
    const giro = async () => {
      if (!attivo || !video.isConnected) { chiudi(); return; }
      try {
        const codici = await lettore.detect(video);
        if (codici.length > 0) {
          chiudi();
          apri(codici[0].rawValue, FRASE_QR_NON_INVITO);
          return;
        }
      } catch { /* fotogramma non pronto */ }
      setTimeout(giro, 250);
    };
    giro();
  });
}
