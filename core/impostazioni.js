// Impostazioni di app (condivise tra i moduli), persistite in localStorage.
// L'identificativo del dispositivo fa eccezione: vive in IndexedDB
// (core/dispositivo.js), perché localStorage è più esposto alle pulizie del
// browser e un identificativo che cambia da solo spezza le sequenze in
// raccolta senza dare alcun segnale.
import { naviga } from './router.js';
import { OPERATORI, operatoreValido, riconosciOperatore, ePersona } from './operatori.js';
import { personaDelDispositivo, haRuolo } from './accesso.js';
import { linkCompleto } from './configurazione-completa.js';
import { riquadriImpostazioni } from './registrazione.js';
import { seguiConferma, mostraConferma } from './dati-tecnici.js';

const CHIAVE = 'llitalia.app';

function leggi() {
  try {
    return JSON.parse(localStorage.getItem(CHIAVE)) || {};
  } catch {
    return {};
  }
}

function scrivi(dati) {
  localStorage.setItem(CHIAVE, JSON.stringify(dati));
}

export const impostazioniApp = {
  // Solo un nome dell'elenco vale come operatore. Un telefono aggiornato da
  // una versione precedente aveva testo libero: se corrisponde a un nome
  // dell'elenco lo si riporta alla grafia ufficiale e si prosegue, altrimenti
  // si risponde «nessuno» e l'app richiede la scelta. Meglio una domanda in
  // più che un invio attribuito per somiglianza.
  //
  // Dalla 0.57.0 (specifica identità §2 e §5): su un dispositivo registrato
  // l'autore è la persona che Francesco gli ha assegnato, non la tendina.
  get autore() {
    const persona = personaDelDispositivo();
    if (persona) return persona.firma;
    const salvato = (leggi().autore || '').trim();
    if (operatoreValido(salvato)) return salvato;
    const riconosciuto = riconosciOperatore(salvato);
    if (riconosciuto) {
      impostazioniApp.autore = riconosciuto;
      return riconosciuto;
    }
    return '';
  },
  set autore(valore) {
    const dati = leggi();
    dati.autore = String(valore).trim();
    scrivi(dati);
  },
  // Il nome con cui si firmano bolle e foto (dalla 0.55.0): l'autore se è una
  // persona, altrimenti ''. Un dispositivo impostato come «Riunione» resta
  // «Riunione» per le segnalazioni, ma non firma niente: Bolle e Foto lo dicono
  // (vistaSenzaFirma) invece di mandare un invio a nome di una sala.
  // Dalla 0.57.0, su un dispositivo registrato: la persona se ha il ruolo
  // `firma` (il «Telefono aziendale» sì, la «Riunione» no), altrimenti ''.
  get firma() {
    const persona = personaDelDispositivo();
    if (persona) return haRuolo('firma') ? persona.firma : '';
    const autore = impostazioniApp.autore;
    return ePersona(autore) ? autore : '';
  },
};

// Bolle e Foto su un dispositivo impostato come «Riunione»: niente invio, e si
// dice perché e dove si cambia. `cosa` è «bolle» o «foto».
export function vistaSenzaFirma(el, cosa) {
  el.innerHTML = `
    <section class="scheda" id="senza-firma">
      <h2>${cosa === 'bolle' ? 'Bolle' : 'Foto cantiere'}</h2>
      <p>Questo dispositivo è ${personaDelDispositivo() ? 'di' : 'impostato come'} <strong>${scappaHtml(impostazioniApp.autore)}</strong>, che non firma ${cosa === 'bolle' ? 'bolle' : 'foto'}.</p>
      <p class="tenue">${personaDelDispositivo() ? 'Se serve, chiedi a Francesco di cambiarlo dal gestionale.' : 'Per mandarne, scegli il tuo nome nelle impostazioni.'}</p>
    </section>
    <a class="btn btn-secondario" href="#/impostazioni">Apri le impostazioni</a>`;
}

// L'elenco come opzioni, con il segnaposto quando non c'è ancora una scelta:
// senza segnaposto il primo nome risulterebbe selezionato senza che nessuno
// l'abbia toccato, e basterebbe non guardare per firmare a nome di Paolo.
function opzioniOperatori(scelto) {
  const segnaposto = operatoreValido(scelto)
    ? '' : '<option value="" selected disabled>— scegli il tuo nome —</option>';
  return segnaposto + OPERATORI.map(nome =>
    `<option value="${scappaHtml(nome)}"${nome === scelto ? ' selected' : ''}>${scappaHtml(nome)}</option>`
  ).join('');
}

// Prima apertura: chiede nome e cognome prima di usare i moduli.
export const FRASE_NOME_DA_SCEGLIERE = 'Scegli il tuo nome dall\'elenco.';

export function vistaBenvenuto(el) {
  el.innerHTML = `
    <section class="scheda">
      <h2>Benvenuto</h2>
      <p>Questa è l'app di cantiere del gruppo <strong>LL Italia</strong>.</p>
      <p>Prima di iniziare, scegli il tuo nome: viene allegato a ogni invio.</p>
      <form id="modulo-benvenuto">
        <div class="campo">
          <label for="autore">Il tuo nome</label>
          <select id="autore" name="autore" required>${opzioniOperatori('')}</select>
          <p class="aiuto tenue">Se il tuo nome non c'è, chiedi in ufficio di aggiungerlo.</p>
          <p id="benvenuto-errore" class="avviso avviso-errore nascosto" role="alert"></p>
        </div>
        <button class="btn btn-primario" type="submit">Salva e continua</button>
      </form>
    </section>
  `;
  // Senza nome la pagina lo dice (dalla 0.62.0, prova a occhi nuovi, rilievo 1):
  // prima c'era al massimo il fumetto del browser.
  const errore = el.querySelector('#benvenuto-errore');
  const menuNome = el.querySelector('#autore');
  const dici = testo => {
    errore.textContent = testo;
    errore.classList.toggle('nascosto', !testo);
  };
  menuNome.addEventListener('invalid', evento => {
    evento.preventDefault();
    dici(FRASE_NOME_DA_SCEGLIERE);
    menuNome.focus();
  });
  menuNome.addEventListener('change', () => dici(''));
  el.querySelector('#modulo-benvenuto').addEventListener('submit', evento => {
    evento.preventDefault();
    const autore = menuNome.value;
    if (!operatoreValido(autore)) {
      dici(FRASE_NOME_DA_SCEGLIERE);
      return;
    }
    impostazioniApp.autore = autore;
    // La barra a sinistra si ridisegna con le voci (rilievo 2): la navigazione
    // qui sotto sostituisce l'indirizzo e non manda `hashchange`.
    window.dispatchEvent(new Event('llitalia:nome'));
    naviga('#/', true);
  });
}

// Le tre scelte del tema, nell'ordine del capitolo «App di cantiere».
const TEMI = [['automatico', 'Automatico'], ['chiaro', 'Chiaro'], ['scuro', 'Scuro']];
const temaScelto = () => (window.temaApp ? window.temaApp.leggi() : 'chiaro');

// Il nome: la tendina su un dispositivo non registrato; su uno registrato
// (dalla 0.57.0, §5) la tendina sparisce e si legge di chi è il dispositivo e il
// suo nome di riconoscimento. La persona la cambia Francesco dal gestionale.
// Grafica del Designer (07/12/2026, §1A): registrato, la tendina e «Salva»
// spariscono; chi è il dispositivo lo dice il riquadro «Questo dispositivo».
function campoNome() {
  if (personaDelDispositivo()) return '';
  return `
        <div class="campo">
          <label for="autore">Il tuo nome</label>
          <select id="autore" name="autore" required>${opzioniOperatori(impostazioniApp.autore)}</select>
          <p class="aiuto tenue">Allegato a ogni invio, condiviso tra tutti i moduli. L'elenco è chiuso perché in raccolta lo stesso nome scritto in due modi diventa due persone.</p>
        </div>`;
}

// Impostazioni di app modificabili in ogni momento.
// Dalla 0.49.0 (revisione grafica, proposte 11 e 12): qui restano il nome e il
// QR, che è uno solo per tutta l'app; l'identificativo del telefono è passato
// in Informazioni, dove sta il resto di ciò che serve al supporto.
// Dalla 0.50.0 un modulo può dichiarare `inImpostazioni(el)`: la shell gli dà
// un riquadro sotto il nome e il modulo decide se disegnarci qualcosa (lo Stato
// fatture: «Telefoni abilitati», solo per Francesco). Come `inCima` in home.
export function vistaImpostazioniApp(el, moduli = []) {
  // Con 1112 px accanto alla barra le schede stanno in due colonne (core/guscio.css, «Due colonne di riquadri da PC»).
  el.classList.add('imp-colonne');
  el.innerHTML = `
    <section class="scheda">
      <h2>Impostazioni app</h2>
      <form id="modulo-impostazioni">
        ${campoNome()}
        <div class="campo">
          <span class="etichetta-campo" id="tema-etichetta">Tema dello schermo</span>
          <div class="selettore-tema" id="selettore-tema" role="radiogroup" aria-labelledby="tema-etichetta">
            ${TEMI.map(([valore, testo]) => `<button type="button" role="radio" data-tema-scelta="${valore}" aria-checked="${valore === temaScelto() ? 'true' : 'false'}">${testo}</button>`).join('')}
          </div>
        </div>
        ${personaDelDispositivo() ? '' : '<button class="btn btn-primario" type="submit">Salva</button>'}
      </form>
      <p id="conferma" class="avviso avviso-info nascosto">Impostazioni salvate.</p>
    </section>
    <div id="riquadri-identita"></div>
    ${moduli.filter(m => typeof m.inImpostazioni === 'function').map(m => `<div class="in-impostazioni" data-modulo="${scappaHtml(m.id)}"></div>`).join('')}
    ${linkCompleto(moduli).link ? `<section class="scheda" id="configura-altro">
      <h2>Configura un altro telefono</h2>
      <p class="tenue">Fai inquadrare un codice QR al telefono nuovo: si configurano insieme ${elencoModuli(linkCompleto(moduli).presenti.map(m => m.configurazione.etichetta))}. Chi ha già l'app configurata non deve usarlo.</p>
      <a class="btn btn-secondario" id="qr-completo" href="#/condividi-tutto">Mostra il codice QR</a>
    </section>` : ''}
    <a class="collegamento" href="#/informazioni">Informazioni sull'app</a>
  `;
  // Il tema si applica subito, senza «Salva», e resta sul telefono (capitolo
  // «App di cantiere», «Tema scuro»). La logica sta in core/tema.js.
  for (const tasto of el.querySelectorAll('[data-tema-scelta]')) {
    tasto.addEventListener('click', () => {
      if (window.temaApp) window.temaApp.imposta(tasto.dataset.temaScelta);
      for (const altro of el.querySelectorAll('[data-tema-scelta]')) {
        altro.setAttribute('aria-checked', altro === tasto ? 'true' : 'false');
      }
    });
  }
  seguiConferma(el.querySelector('#modulo-impostazioni'), el.querySelector('#conferma'));
  el.querySelector('#modulo-impostazioni').addEventListener('submit', evento => {
    evento.preventDefault();
    const menu = el.querySelector('#autore');
    if (!menu) {
      mostraConferma(el.querySelector('#conferma'), 'Impostazioni salvate.');
      return;
    }
    const autore = menu.value;
    if (!operatoreValido(autore)) return;
    impostazioniApp.autore = autore;
    mostraConferma(el.querySelector('#conferma'), 'Impostazioni salvate.');
  });
  // «Questo dispositivo» e, per chi amministra, «Gestione» (dalla 0.57.0).
  riquadriImpostazioni(el.querySelector('#riquadri-identita'));
  for (const modulo of moduli.filter(m => typeof m.inImpostazioni === 'function')) {
    const riquadro = el.querySelector(`.in-impostazioni[data-modulo="${modulo.id}"]`);
    Promise.resolve().then(() => modulo.inImpostazioni(riquadro)).catch(() => { riquadro.innerHTML = ''; });
  }
}

// «Bolle, Foto cantiere e Segnalazioni»: l'elenco a parole, solo i moduli della persona (n. 72).
function elencoModuli(nomi) {
  const n = nomi.map(scappaHtml);
  return n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`;
}

export function scappaHtml(testo) {
  return String(testo)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
