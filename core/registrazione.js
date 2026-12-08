// La registrazione del dispositivo (dalla 0.57.0, specifica identità §5) e il
// riquadro «Questo dispositivo» delle Impostazioni.
//
// Grafica e testi: ritorno del Designer del 07/12/2026 16:27 (§1A, §1B e la
// tabella dei testi definitivi §7a, decisi da Francesco: «testi chiari e
// concisi. Non righe di spiegazione»). Lo stato lo dicono pillola, comando ed
// errore.
//
// La logica (chiave, richiesta firmata, stato) sta in core/accesso.js: qui solo
// le viste.
import { scappaHtml } from './impostazioni.js';
import { naviga } from './router.js';
import {
  statoAccesso, registrato, amministra, chiediRegistrazione, aggiornaAccesso, accessoDisponibile, avvisoBreve, FRASI_ACCESSO,
  tipoDispositivo, chiamaAccesso, salvaStatoAccesso, soloRegistratiAcceso,
} from './accesso.js';
import { chiaveTelefono } from './chiave-telefono.js';
import { ROTTA_COLLEGA } from './collega.js';

export const ROTTA_REGISTRAZIONE = '#/registrazione';
// Il QR della registrazione: prefisso, impronta e codice. Il gestionale accetta
// anche quello della richiesta dello Stato fatture della 0.50.0 (`LLISF1`).
export const PREFISSO_QR = 'LLID1';
// La richiesta partita senza rete: la stessa per la registrazione e per l'invito.
export const FRASE_RICHIESTA_SENZA_RETE = 'Richiesta non partita: serve la connessione. Riprova.';
// Dalla 0.62.0 (prova, rilievo 10): dove si usa il codice, quando chi abilita non è davanti.
// Prova a occhi nuovi, rilievo 11: dopo la registrazione la tendina del nome
// sparisce; la riga dice perché e chi lo cambia.
export const FRASE_NOME_DAL_GESTIONALE = 'L\'app usa questo nome al posto di quello scelto prima. Lo cambia Francesco dal gestionale.';
export const FRASE_CODICE_A_DISTANZA = 'Se Francesco non è qui, mandagli il codice e il nome del dispositivo: lo scrive nella pagina Gestione, e con questa pagina aperta il dispositivo si abilita da solo.';
// Mentre si aspetta l'abilitazione, l'app ricontrolla da sola (§5).
const RICONTROLLO_ATTESA_MS = 15000;

export function assicuraStileIdentita() {
  if (document.getElementById('stile-identita')) return;
  const c = document.createElement('link');
  c.id = 'stile-identita';
  c.rel = 'stylesheet';
  c.href = './core/identita.css';
  document.head.appendChild(c);
}

// La spunta disegnata (quella di «Niente tocca a te»), per «Fatto» e «Salvato».
export const SPUNTA = '<svg class="spunta-ok" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><path d="M4 12.5l5 5L20 6.5" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const dataIt = iso => {
  const d = new Date(iso || '');
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
};
const tipoIt = t => (t === 'pc' ? 'PC' : t === 'telefono' ? 'Telefono' : '');

// In che stato è il dispositivo, per le viste: registrato, in-attesa,
// revocato, non-registrato.
export function statoRegistrazione() {
  const s = statoAccesso();
  if (registrato()) return 'registrato';
  if (s && s.partizione === 'revocati') return 'revocato';
  if (s && s.chiesto && s.partizione === 'in-attesa') return 'in-attesa';
  return 'non-registrato';
}

// --- Impostazioni: «Questo dispositivo» e, per chi amministra, «Gestione» -----
export function riquadriImpostazioni(el) {
  assicuraStileIdentita();
  const stato = statoRegistrazione();
  const s = statoAccesso() || {};
  let dentro = '';
  if (stato === 'registrato') {
    const d = s.dispositivo || {};
    const sotto = [d.nome, d.abilitato ? `registrato il ${dataIt(d.abilitato)}` : ''].filter(Boolean).join(' · ');
    dentro = `<p class="valore-unico" id="dispositivo-di">Questo dispositivo è di <span id="persona-dispositivo">${scappaHtml(s.persona.firma)}</span>${sotto ? `<span class="tenue" id="nome-dispositivo">${scappaHtml(sotto)}</span>` : ''}</p>
      <p class="aiuto tenue" id="nome-dal-gestionale">${FRASE_NOME_DAL_GESTIONALE}</p>`;
  } else if (stato === 'in-attesa') {
    dentro = `<p><span class="badge badge-invio" id="stato-registrazione">Richiesta in attesa</span></p>
      <a class="btn btn-secondario" id="vai-registrazione" href="${ROTTA_REGISTRAZIONE}">Riapri la richiesta</a>`;
  } else if (stato === 'revocato') {
    dentro = `<p><span class="badge badge-errore" id="stato-registrazione">Registrazione revocata</span></p>
      <a class="btn btn-secondario" id="vai-registrazione" href="${ROTTA_REGISTRAZIONE}">Chiedi di nuovo la registrazione</a>`;
  } else {
    // Dalla 0.62.0 (momento 2): un solo ingresso, la pagina «Collega questo
    // dispositivo» (invito o, in fondo, la registrazione col codice).
    dentro = `<p><span class="badge" id="stato-registrazione">Non registrato</span></p>
      <a class="btn btn-secondario" id="vai-collega" href="${ROTTA_COLLEGA}">Collega questo dispositivo</a>`;
  }
  el.innerHTML = `
    <section class="scheda" id="questo-dispositivo">
      <h2>Questo dispositivo</h2>
      ${dentro}
    </section>
    ${amministra() ? `
    <section class="scheda" id="riquadro-gestione">
      <h2>Gestione</h2>
      <p class="pillole-gestione" id="pillole-gestione"></p>
      <a class="btn btn-secondario" href="#/gestione">Apri persone e dispositivi</a>
    </section>` : ''}`;
  if (amministra()) contaDaFare(el.querySelector('#pillole-gestione'));
}

// Le due pillole di «Gestione», solo se non sono zero. Senza rete restano vuote.
async function contaDaFare(dove) {
  if (!dove || navigator.onLine === false) return;
  try {
    const e = await chiamaAccesso('elenco');
    if (!dove.isConnected) return;
    const pillole = [];
    if (e.inAttesa.length) pillole.push(`<span class="badge badge-invio">${e.inAttesa.length} ${e.inAttesa.length === 1 ? 'richiesta' : 'richieste'} in attesa</span>`);
    if (e.daAssegnare.length) pillole.push(`<span class="badge badge-invio">${e.daAssegnare.length} da assegnare</span>`);
    dove.innerHTML = pillole.join(' ');
  } catch { /* le pillole sono un aiuto: senza, il gestionale si apre lo stesso */ }
}

// --- La pagina #/registrazione -----------------------------------------------
export function vistaRegistrazione(el, _sotto, parametri = new URLSearchParams()) {
  assicuraStileIdentita();
  const daStatoFatture = parametri.get('da') === 'stato-fatture';
  const soloQui = soloRegistratiAcceso() && !registrato();
  const torna = soloQui ? '' : `<a class="btn btn-secondario" id="torna-impostazioni" href="#/impostazioni">Torna alle impostazioni</a>`;
  const manca = accessoDisponibile();
  const stato = statoRegistrazione();

  if (stato === 'registrato') {
    disegnaAbilitato(el);
    return;
  }
  if (manca) {
    el.innerHTML = `<section class="scheda" id="registrazione"><h2>Registra questo dispositivo</h2><p class="avviso avviso-attenzione" id="reg-frase">${scappaHtml(FRASI_ACCESSO[manca])}</p></section>${torna}`;
    return;
  }
  if (stato === 'in-attesa') {
    disegnaAttesa(el, torna);
    return;
  }

  // --- Richiesta
  el.innerHTML = `
    ${daStatoFatture ? '<p class="avviso avviso-info" id="reg-da-stato-fatture">Per lo Stato fatture registra questo dispositivo.</p>' : ''}
    <section class="scheda" id="registrazione">
      <h2>Registra questo dispositivo</h2>
      <div class="campo">
        <label for="reg-nome">Nome del dispositivo</label>
        <input id="reg-nome" aria-describedby="reg-nome-aiuto" type="text" maxlength="40" autocomplete="off" placeholder="Telefono di Giovanni">
        <p class="aiuto tenue" id="reg-nome-aiuto">Almeno 3 lettere.</p>
      </div>
      <button class="btn btn-primario" id="reg-chiedi" type="button" disabled>Chiedi la registrazione</button>
      <div id="reg-esito"></div>
    </section>
    ${torna}`;
  const nome = el.querySelector('#reg-nome');
  const chiedi = el.querySelector('#reg-chiedi');
  const esito = el.querySelector('#reg-esito');
  nome.addEventListener('input', () => { chiedi.disabled = nome.value.trim().length < 3; });
  chiedi.addEventListener('click', async () => {
    if (nome.value.trim().length < 3) return;
    chiedi.disabled = true;
    esito.innerHTML = '';
    try {
      const r = await chiediRegistrazione(nome.value.trim(), tipoDispositivo());
      if (r.esito === 'gia_abilitato') {
        await aggiornaAccesso().catch(() => null);
        // Abilitato ma senza persona (un dispositivo migrato dallo Stato
        // fatture): resta «Non registrato» finché Francesco non lo assegna.
        // La pagina non si ridisegna, altrimenti tornerebbe vuota e il tocco
        // dopo darebbe di nuovo lo stesso esito (decisione di Francesco del
        // 07/12/2026, via il Responsabile App).
        if (!registrato()) {
          esito.innerHTML = '<p class="avviso avviso-attenzione" id="reg-da-assegnare">Francesco deve assegnarlo a una persona.</p>';
          chiedi.disabled = nome.value.trim().length < 3;
          return;
        }
      } else {
        salvaStatoAccesso({ dispositivo: { nome: nome.value.trim(), tipo: tipoDispositivo(), abilitato: '' } });
      }
      vistaRegistrazione(el, '', new URLSearchParams());
    } catch (e) {
      esito.innerHTML = e.caso === 'rete'
        ? `<p class="avviso avviso-errore" id="reg-errore" data-caso="rete">${scappaHtml(FRASE_RICHIESTA_SENZA_RETE)}</p>`
        : avvisoBreve('Richiesta non partita: ', e, 'reg-errore');
      chiedi.disabled = nome.value.trim().length < 3;
    }
  });
}

function disegnaAbilitato(el) {
  const s = statoAccesso();
  el.innerHTML = `
    <section class="scheda" id="registrazione">
      <h2>Questo dispositivo</h2>
      <p class="avviso avviso-info avviso-fatto" id="reg-fatto">${SPUNTA}<span>Fatto: questo dispositivo è di ${scappaHtml(s.persona.firma)}.</span></p>
    </section>
    <a class="btn btn-primario" id="vai-home" href="#/home">Vai alla home</a>`;
}

async function disegnaAttesa(el, torna) {
  const s = statoAccesso() || {};
  const d = s.dispositivo || {};
  el.innerHTML = `
    <section class="scheda" id="registrazione">
      <h2>Fai inquadrare a Francesco</h2>
      ${d.nome ? `<p class="tenue" id="reg-nome-dispositivo">${scappaHtml(d.nome)}</p>` : ''}
      <div id="reg-qr" class="qr-registrazione" role="img" aria-label="Codice QR della richiesta"></div>
      <p class="codice-registrazione">Codice <strong id="reg-codice">${scappaHtml(s.codice || '')}</strong></p>
      <p class="tenue" id="reg-codice-aiuto">${FRASE_CODICE_A_DISTANZA}</p>
      <button class="btn btn-secondario" id="reg-controlla" type="button">Controlla adesso</button>
      <p class="tenue nascosto" id="reg-non-ancora">Non ancora abilitato.</p>
      <div id="reg-esito"></div>
    </section>
    ${torna}`;
  const pagina = el.querySelector('#registrazione');
  const viva = () => pagina.isConnected;
  disegnaQr(el.querySelector('#reg-qr'), s.codice);

  // Il controllo: a mano («Controlla adesso») o da solo ogni 15 secondi finché
  // la pagina è aperta. Abilitato → «Fatto»; revocato o sconosciuto → di nuovo
  // la richiesta.
  let timer = null;
  const controlla = async aMano => {
    if (!viva()) return;
    const nonAncora = el.querySelector('#reg-non-ancora');
    const esito = el.querySelector('#reg-esito');
    try {
      const n = await aggiornaAccesso();
      if (!viva()) return;
      if (n.registrato) {
        disegnaAbilitato(el);
        window.dispatchEvent(new CustomEvent('llitalia:accesso'));
        return;
      }
      if (n.partizione !== 'in-attesa') {
        vistaRegistrazione(el, '', new URLSearchParams());
        return;
      }
      if (n.codice && n.codice !== s.codice) {
        el.querySelector('#reg-codice').textContent = n.codice;
        disegnaQr(el.querySelector('#reg-qr'), n.codice);
      }
      esito.innerHTML = '';
      if (aMano) nonAncora.classList.remove('nascosto');
    } catch (e) {
      if (!viva()) return;
      if (aMano) {
        nonAncora.classList.add('nascosto');
        esito.innerHTML = avvisoBreve('Non controllato: ', e, 'reg-errore-controllo');
      }
    }
    if (viva()) {
      clearTimeout(timer);
      timer = setTimeout(() => controlla(false), RICONTROLLO_ATTESA_MS);
    }
  };
  el.querySelector('#reg-controlla').addEventListener('click', () => {
    el.querySelector('#reg-non-ancora').classList.add('nascosto');
    controlla(true);
  });
  timer = setTimeout(() => controlla(false), RICONTROLLO_ATTESA_MS);
}

// Il QR: nero su bianco nei due temi, versione 4, 4 moduli di margine (la
// misura la dà il foglio di stile: 8 px a modulo al telefono, 12 dal PC).
async function disegnaQr(contenitore, codice) {
  if (!contenitore || !codice) return;
  const chiave = await chiaveTelefono();
  if (!chiave) return;
  contenitore.dataset.contenuto = `${PREFISSO_QR}:${chiave.impronta}:${codice}`;
  try {
    const { default: qrcode } = await import('./vendor/qrcode.mjs');
    const q = qrcode(4, 'M');
    q.addData(contenitore.dataset.contenuto);
    q.make();
    contenitore.innerHTML = q.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
  } catch {
    contenitore.innerHTML = '<p class="avviso avviso-errore">Codice QR non disegnabile qui: fai leggere a Francesco il codice qui sotto.</p>';
  }
}

// Con «Solo dispositivi registrati» acceso, un dispositivo non registrato vede
// solo la registrazione (§5). La guardia la monta la shell (core/app.js).
export function guardiaRegistrazione(percorso) {
  if (!soloRegistratiAcceso() || registrato()) return '';
  // Anche l'invito (0.58.0): è un altro modo di registrarsi.
  return ['#/registrazione', '#/invito', '#/collega', '#/informazioni'].includes(percorso) ? '' : ROTTA_REGISTRAZIONE;
}
