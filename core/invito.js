// La registrazione con un invito (dalla 0.58.0, aggiunta «registrazione con un
// invito e un solo QR» del Responsabile App del 07/12/2026).
//
// Chi amministra tocca «Invita un dispositivo» sulla persona, nel gestionale: la
// funzione `accesso` crea un invito usa e getta di 15 minuti e ne tiene solo
// l'impronta. Il segreto torna una volta sola, a questo dispositivo, che lo
// mette nel link e nel QR. Il dispositivo invitato apre il link, scrive (o
// lascia) il nome del dispositivo e tocca «Registra»: si registra già abilitato
// a nome della persona, senza passare dalle «Richieste in attesa».
//
// Il link: `…#/invito?i=…&f=…&n=…`
//   i  il segreto dell'invito (43 caratteri base64url);
//   f  l'indirizzo delle funzioni fino a `…/` (quello dell'elenco delle
//      segnalazioni senza `segnalazioni-elenco`);
//   n  il nome della persona, per scriverlo sulla pagina prima di chiedere.
// Tutto nell'hash, che il browser non manda a GitHub Pages; alla funzione il
// segreto va nel CORPO della richiesta firmata, mai nell'indirizzo. Nessun URL
// dei flow: Bolle e Foto passano dai ponti delle funzioni (0.58.0).
//
// Dalla 0.66.0 (correzione degli accessi, Francesco 12/12/2026) il link NON
// porta più la chiave delle funzioni (`q`) né il codice di accesso (`t`), che
// sono uguali per tutti: un link o un QR inoltrato li consegnava a chiunque.
// Il dispositivo invitato li riceve dalla funzione `accesso-invito`, nella
// risposta di un riscatto riuscito (core/accesso.js, riscattaInvito). Un link
// fatto da un'app di prima, con `q` e `t`, si legge ancora: quei due si
// ignorano.
//
// Grafica e testi: ritorno del Designer del 07/12/2026 19:44.
import { scappaHtml } from './impostazioni.js';
import { pulisciParametri } from './router.js';
import { accessoServer } from './storico-server.js';
import {
  registrato, statoAccesso, riscattaInvito, chiamaAccesso, salvaStatoAccesso, aggiornaAccesso, avvisoBreve, tecnicoAccesso, FRASI_ACCESSO, tipoDispositivo,
} from './accesso.js';
import { chiaveSupportata } from './chiave-telefono.js';
import { nascondiTecnico } from './tecnico.js';
import { assicuraStileIdentita, SPUNTA, FRASE_RICHIESTA_SENZA_RETE } from './registrazione.js';

export const ROTTA_INVITO = '#/invito';
const SEGRETO = /^[A-Za-z0-9_-]{43}$/;
// I segreti degli inviti creati da QUESTO dispositivo, per rimostrare il QR
// finché la scheda resta aperta: il server ha solo l'impronta.
const CHIAVE_CREATI = 'llitalia.invitiCreati';
// L'invito ricevuto, tolto dall'indirizzo appena letto: una ricarica della
// pagina non lo perde.
const CHIAVE_RICEVUTO = 'llitalia.invitoRicevuto';
const h = scappaHtml;

// Le frasi dei casi della pagina d'arrivo (Designer, 07/12/2026 19:44).
export const FRASI_INVITO = {
  gia_registrato: 'Questo dispositivo è già di {persona}: l\'invito non serve.',
  link_non_valido: FRASI_ACCESSO.invito_non_valido,
  // Designer, C19 (09/12/2026 08:30): l'indirizzo del server non va sullo
  // schermo; resta nel title e in console (core/tecnico.js).
  altro_server: 'Questo dispositivo è collegato a un\'altra app LL Italia: se lo registri, passa a questa.',
};

// --- Il link ---------------------------------------------------------------------
// Il link dell'invito `segreto` per `persona`, o '' se questo dispositivo non
// conosce l'indirizzo delle funzioni.
export function linkInvito(segreto, persona) {
  const a = accessoServer();
  if (!a || !SEGRETO.test(String(segreto || ''))) return '';
  let u;
  try {
    u = new URL(a.indirizzo);
  } catch {
    return '';
  }
  if (!/\/segnalazioni-elenco\/?$/.test(u.pathname)) return '';
  const f = `${u.origin}${u.pathname.replace(/segnalazioni-elenco\/?$/, '')}`;
  // `/`, `:` e `=` restano in chiaro: sono leciti in un valore e ogni carattere
  // in meno fa il QR più piccolo. URLSearchParams li rilegge uguali.
  const val = s => encodeURIComponent(String(s || '')).replace(/%2F/gi, '/').replace(/%3A/gi, ':').replace(/%3D/gi, '=');
  // Niente chiave della funzione né codice di accesso (dalla 0.66.0).
  const parti = { i: segreto, f, n: persona };
  return `${location.origin}${location.pathname}${ROTTA_INVITO}?${Object.entries(parti).map(([k, v]) => `${k}=${val(v)}`).join('&')}`;
}

// I dati di un link d'invito, o null se non bastano. `q` e `t` dei link fatti
// dalle app di prima della 0.66.0 non si leggono: chiave e codice arrivano
// dal riscatto.
export function leggiLinkInvito(parametri) {
  const segreto = parametri.get('i') || '';
  const f = parametri.get('f') || '';
  if (!SEGRETO.test(segreto) || !f) return null;
  let base;
  try {
    base = new URL(f);
    if (!['https:', 'http:'].includes(base.protocol) || !base.pathname.endsWith('/') || base.search || base.hash) return null;
  } catch {
    return null;
  }
  return { segreto, base: base.toString(), persona: (parametri.get('n') || '').slice(0, 60) };
}

// Gli indirizzi delle segnalazioni dopo il riscatto: quelli di sempre, con la
// chiave della funzione ricevuta dal server (`?code=`, come i telefoni di prima).
export function indirizziDaRiscatto(base, chiave) {
  const q = `code=${encodeURIComponent(chiave)}`;
  return {
    elenco: new URL(`segnalazioni-elenco?${q}`, base).toString(),
    segnalazioni: new URL(`segnalazioni?${q}`, base).toString(),
  };
}

// --- Gli inviti creati qui (per il gestionale) ----------------------------------
function leggiCreati() {
  try {
    const c = JSON.parse(sessionStorage.getItem(CHIAVE_CREATI));
    return c && typeof c === 'object' ? c : {};
  } catch {
    return {};
  }
}
export function ricordaInvito(id, segreto) {
  const c = leggiCreati();
  c[id] = segreto;
  try { sessionStorage.setItem(CHIAVE_CREATI, JSON.stringify(c)); } catch { /* resta solo il riquadro senza QR */ }
}
export function segretoDi(id) {
  const s = leggiCreati()[id];
  return SEGRETO.test(String(s || '')) ? s : '';
}
// Tiene solo i segreti degli inviti ancora aperti.
export function dimenticaInviti(apertiIds) {
  const c = leggiCreati();
  const restano = Object.fromEntries(Object.entries(c).filter(([id]) => apertiIds.includes(id)));
  try { sessionStorage.setItem(CHIAVE_CREATI, JSON.stringify(restano)); } catch { /* niente */ }
}

// Il QR dell'invito: nero su bianco, 4 moduli di margine, almeno 5 px a modulo
// al telefono e 12 dal PC (la misura la dà il foglio di stile con --moduli).
export async function disegnaQrInvito(contenitore, link) {
  if (!contenitore || !link) return;
  try {
    const { default: qrcode } = await import('./vendor/qrcode.mjs');
    const q = qrcode(0, 'L');
    q.addData(link);
    q.make();
    const n = q.getModuleCount();
    contenitore.dataset.moduli = String(n);
    contenitore.dataset.versione = String((n - 17) / 4);
    contenitore.style.setProperty('--moduli', String(n + 8));
    contenitore.innerHTML = q.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
  } catch {
    contenitore.innerHTML = '<p class="avviso avviso-errore">Codice QR non disegnabile qui: usa «Copia il link».</p>';
  }
}

// --- La pagina d'arrivo #/invito ------------------------------------------------
function leggiRicevuto() {
  try {
    const r = JSON.parse(sessionStorage.getItem(CHIAVE_RICEVUTO));
    // `base` dalla 0.66.0: un invito letto da un'app di prima non serve più.
    return r && SEGRETO.test(String(r.segreto || '')) && typeof r.base === 'string' ? r : null;
  } catch {
    return null;
  }
}
function dimenticaRicevuto() {
  try { sessionStorage.removeItem(CHIAVE_RICEVUTO); } catch { /* niente */ }
}

const vaiHome = '<a class="btn btn-primario" id="vai-home" href="#/home">Vai alla home</a>';

// L'avviso dentro la scheda, sotto il titolo (Designer, controllo delle schermate).
function disegnaCaso(el, classe, testo, id) {
  el.innerHTML = `<section class="scheda" id="invito"><h2>Registra questo dispositivo</h2>
      <p class="avviso ${classe}" id="${id}">${h(testo)}</p></section>
    ${vaiHome}`;
}

function disegnaFatto(el, firma) {
  el.innerHTML = `
    <section class="scheda" id="registrazione">
      <h2>Questo dispositivo</h2>
      <p class="avviso avviso-info avviso-fatto" id="reg-fatto">${SPUNTA}<span>Fatto: questo dispositivo è di ${h(firma)}.</span></p>
    </section>
    ${vaiHome}`;
}

// I casi dell'invito che chiudono la pagina, col tipo dell'avviso.
const CASI_FINALI = {
  invito_scaduto: 'avviso-attenzione', invito_usato: 'avviso-attenzione', invito_annullato: 'avviso-attenzione', invito_non_valido: 'avviso-errore',
  invito_persona_disattivata: 'avviso-attenzione',
};

// La prova del collegamento ricevuto col riscatto (rilettura della 0.66.0,
// punto 4): una lettura firmata leggera (`stato`, la stessa del ricontrollo)
// con la chiave e il codice appena arrivati, PRIMA di salvarli. Questi due
// rifiuti dicono che il collegamento è rotto (chiave delle funzioni rifiutata
// da Azure, codice rifiutato dalla funzione): la configurazione non si tocca e
// la pagina lo dice. Ogni altro errore (rete, tempo) non dice niente del
// collegamento: si salva come prima e il ricontrollo farà il resto.
export const COLLEGAMENTO_ROTTO = ['chiave_funzione_rifiutata', 'token_non_valido'];
function avvisoCollegamentoRotto(errore) {
  const tecnico = tecnicoAccesso(errore).replace(/[^\w ,.]/g, '');
  return `<p class="avviso avviso-errore" id="invito-errore" data-caso="collegamento_rotto" data-tecnico="${tecnico}" title="${tecnico}">${h(nascondiTecnico(FRASI_ACCESSO.collegamento_rotto, tecnico))}</p>`;
}

export function vistaInvito(el, moduli, parametri = new URLSearchParams()) {
  assicuraStileIdentita();
  let dati = null;
  if (parametri.has('i')) {
    dati = leggiLinkInvito(parametri);
    // Il link non resta nell'indirizzo né nella cronologia del browser.
    pulisciParametri();
  } else {
    dati = leggiRicevuto();
  }
  // Il segreto resta nella scheda solo finché la pagina può servire (revisore).
  dimenticaRicevuto();
  if (!dati) {
    disegnaCaso(el, 'avviso-errore', FRASI_INVITO.link_non_valido, 'invito-caso');
    return;
  }
  if (registrato()) {
    disegnaCaso(el, 'avviso-info', FRASI_INVITO.gia_registrato.replace('{persona}', () => statoAccesso().persona.firma), 'invito-caso');
    return;
  }
  if (!chiaveSupportata()) {
    disegnaCaso(el, 'avviso-attenzione', FRASI_ACCESSO.chiave_non_supportata, 'invito-caso');
    return;
  }
  try { sessionStorage.setItem(CHIAVE_RICEVUTO, JSON.stringify(dati)); } catch { /* resta in memoria */ }
  // Un dispositivo già collegato a un altro server lo dice prima di cambiarlo
  // (revisore: come il link di configurazione, che mostra il dominio).
  const ora = accessoServer();
  const host = u => { try { return new URL(u).host; } catch { return ''; } };
  const altro = ora && host(ora.indirizzo) !== host(dati.base) ? host(dati.base) : '';
  const tipo = tipoDispositivo() === 'pc' ? 'PC' : 'Telefono';
  const proposto = (dati.persona ? `${tipo} di ${dati.persona}` : tipo).slice(0, 40);
  el.innerHTML = `
    <section class="scheda" id="invito">
      <h2>Registra questo dispositivo</h2>
      ${dati.persona ? `<p class="valore-unico" id="invito-per">Invito per <strong>${h(dati.persona)}</strong></p>` : ''}
      ${altro ? `<p class="avviso avviso-attenzione" id="invito-altro-server">${h(nascondiTecnico(FRASI_INVITO.altro_server, `server ${altro}`))}</p>` : ''}
      <div class="campo">
        <label for="invito-nome">Nome del dispositivo</label>
        <input id="invito-nome" type="text" maxlength="40" autocomplete="off" value="${h(proposto)}">
      </div>
      <button class="btn btn-primario" id="invito-registra" type="button">Registra</button>
      <div id="invito-esito"></div>
    </section>`;
  const nome = el.querySelector('#invito-nome');
  const registra = el.querySelector('#invito-registra');
  const esito = el.querySelector('#invito-esito');
  const aggiornaTasto = () => { registra.disabled = nome.value.trim().length < 3; };
  aggiornaTasto();
  nome.addEventListener('input', aggiornaTasto);
  registra.addEventListener('click', async () => {
    if (nome.value.trim().length < 3) return;
    registra.disabled = true;
    esito.innerHTML = '';
    let r;
    let indirizzi = null;
    try {
      const { idDispositivo } = await import('./dispositivo.js');
      // Al server del link, senza salvarlo: si salva solo se risponde bene.
      // Dalla 0.66.0 alla funzione senza chiave, che nella risposta di un
      // riscatto riuscito manda chiave delle funzioni e codice di accesso.
      r = await riscattaInvito(dati.base, { invito: dati.segreto, nome: nome.value.trim(), tipo: tipoDispositivo(), idDispositivo: await idDispositivo() });
      const c = r.collegamento;
      if (c && typeof c.chiave === 'string' && c.chiave && typeof c.token === 'string' && c.token) {
        indirizzi = { ...indirizziDaRiscatto(dati.base, c.chiave), token: c.token };
      } else if (!(r.esito === 'gia_abilitato' && accessoServer())) {
        // Registrato ma senza collegamento: lo dice (riprovando, lo stesso
        // dispositivo con lo stesso invito lo riceve). Già registrato e già
        // collegato: non serve.
        const e = new Error('collegamento_mancante');
        e.caso = 'collegamento_mancante';
        throw e;
      }
    } catch (e) {
      if (CASI_FINALI[e.caso]) {
        dimenticaRicevuto();
        disegnaCaso(el, CASI_FINALI[e.caso], FRASI_ACCESSO[e.caso], 'invito-caso');
        return;
      }
      esito.innerHTML = e.caso === 'rete'
        ? `<p class="avviso avviso-errore" id="invito-errore" data-caso="rete">${h(FRASE_RICHIESTA_SENZA_RETE)}</p>`
        // «Non registrato.» frase a sé, poi la frase del caso con la maiuscola
        // (Designer, controllo delle tavole 0.66.0, 12/12/2026 15:57: mai due
        // due punti, uguale per tutti i rifiuti di «Registra»).
        : avvisoBreve('Non registrato. ', e, 'invito-errore');
      aggiornaTasto();
      return;
    }
    if (indirizzi) {
      try {
        await chiamaAccesso('stato', {}, { server: { indirizzo: indirizzi.elenco, token: indirizzi.token } });
      } catch (e) {
        if (COLLEGAMENTO_ROTTO.includes(e.caso)) {
          // L'invito resta nella scheda: riprovando, lo stesso dispositivo
          // riceve di nuovo il collegamento (funzioni/src/accesso.js).
          esito.innerHTML = avvisoCollegamentoRotto(e);
          aggiornaTasto();
          return;
        }
      }
    }
    dimenticaRicevuto();
    // L'indirizzo delle funzioni, come da un QR di configurazione delle
    // segnalazioni: serve, da adesso, per l'identità e i ponti di Bolle e Foto.
    const s = moduli.find(m => m.configurazione && m.configurazione.chiave === 's');
    if (s && indirizzi) s.configurazione.applica({ endpoint: indirizzi.segnalazioni, token: indirizzi.token, secondo: indirizzi.elenco });
    salvaStatoAccesso({
      chiesto: true, controllatoIl: '', dispositivo: { nome: r.nome || nome.value.trim(), tipo: tipoDispositivo(), abilitato: new Date().toISOString() },
    });
    await aggiornaAccesso().catch(() => null);
    window.dispatchEvent(new CustomEvent('llitalia:accesso'));
    // Già registrato col collegamento ricevuto adesso: è la ripresa di un
    // riscatto la cui risposta era andata persa (0.66.0), quindi «Fatto».
    if (r.esito === 'gia_abilitato' && !indirizzi) {
      disegnaCaso(el, 'avviso-info', FRASI_INVITO.gia_registrato.replace('{persona}', () => r.persona || ''), 'invito-caso');
      return;
    }
    disegnaFatto(el, registrato() ? statoAccesso().persona.firma : r.persona);
  });
}
