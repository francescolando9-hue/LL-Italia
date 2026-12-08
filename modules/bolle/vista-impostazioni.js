// Impostazioni del modulo Bolle: endpoint, token, foto conservate.
// La modalità mock non è più un interruttore: era un'opzione di sviluppo in
// mano all'operatore, e accesa per sbaglio significava bolle mai arrivate.
// L'elenco cantieri non è modificabile dal dispositivo: sta in core/cantieri.js,
// perché un codice commessa errato arriverebbe al magazzino come inesistente.
import { scappaHtml } from '../../core/impostazioni.js';
import {
  impostazioniBolle, salvaImpostazioniBolle, normalizzaEndpoint,
  endpointDaCorreggere, API_VERSION,
} from './impostazioni.js';
import {
  datiTecnici, aggiornaStatoCollegamento, seguiConferma, mostraConferma, FRASE_SALVATO_SENZA_INDIRIZZO,
} from '../../core/dati-tecnici.js';
import { modoCollegato, rigaPonte, etichettaEndpoint, aiutoEndpoint } from '../../core/ponte.js';
import * as coda from './coda.js';

// Dalla 0.49.0 (revisione grafica, proposte 9, 10 e 11): indirizzo e codice
// stanno in «Dati tecnici», chiuso quando il telefono è collegato; l'elenco dei
// cantieri non si mostra più qui (è il menù della schermata Bolle); il QR del
// modulo non c'è più: il QR è uno solo, in Impostazioni dell'app.
export function vistaImpostazioniBolle(el) {
  const impostazioni = impostazioniBolle();
  el.innerHTML = `
    <section class="scheda">
      <h2>Impostazioni Bolle</h2>
      <form id="modulo-imp-bolle">
        ${datiTecnici(modoCollegato('bolle', impostazioni), `
        ${rigaPonte('bolle')}
        <div class="campo">
          <label for="endpoint">${etichettaEndpoint('bolle')}</label>
          <input id="endpoint" type="url" inputmode="url" placeholder="https://&hellip;"
                 value="${scappaHtml(impostazioni.endpoint)}">
          <p class="aiuto tenue">${aiutoEndpoint('bolle', 'Lo dà Francesco e resta solo su questo dispositivo.')}</p>
        </div>
        <div class="campo">
          <label for="token">Codice di accesso</label>
          <input id="token" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"
                 value="${scappaHtml(impostazioni.token)}">
          <p class="aiuto tenue">Lo dà Francesco, insieme all'indirizzo.</p>
        </div>`)}
        <div class="campo">
          <label for="conserva">Foto inviate da conservare (ultime N)</label>
          <input id="conserva" type="number" inputmode="numeric" min="0" step="1"
                 value="${impostazioni.conservaUltime}">
          <p class="aiuto tenue">Le foto confermate dal server oltre le ultime N vengono eliminate dal dispositivo.</p>
        </div>
        <button class="btn btn-primario" type="submit">Salva</button>
      </form>
      <p id="conferma" class="avviso avviso-info nascosto"></p>
    </section>
    <a class="btn btn-secondario" href="#/bolle">Torna a Bolle</a>
  `;

  seguiConferma(el.querySelector('#modulo-imp-bolle'), el.querySelector('#conferma'));
  el.querySelector('#modulo-imp-bolle').addEventListener('submit', async evento => {
    evento.preventDefault();
    const endpointInserito = el.querySelector('#endpoint').value.trim();
    const corretto = endpointDaCorreggere(endpointInserito);
    const conserva = parseInt(el.querySelector('#conserva').value, 10);
    const nuove = salvaImpostazioniBolle({
      endpoint: endpointInserito,
      token: el.querySelector('#token').value.trim(),
      conservaUltime: Number.isInteger(conserva) && conserva >= 0
        ? conserva : impostazioniBolle().conservaUltime,
    });
    if (endpointInserito) el.querySelector('#endpoint').value = normalizzaEndpoint(endpointInserito);
    el.querySelector('#token').value = nuove.token;
    // Il nuovo limite di conservazione si applica subito.
    await coda.potaInviate(nuove.conservaUltime);
    aggiornaStatoCollegamento(el, modoCollegato('bolle', nuove));
    const conferma = el.querySelector('#conferma');
    if (!modoCollegato('bolle', nuove)) mostraConferma(conferma, FRASE_SALVATO_SENZA_INDIRIZZO('le bolle'), 'attenzione');
    else mostraConferma(conferma, corretto
      ? `Impostazioni salvate. Versione API dell'endpoint corretta a ${API_VERSION}.`
      : 'Impostazioni salvate.');
  });
}
