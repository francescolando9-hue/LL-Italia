// L'area «Giri» della Home, per chi amministra (dalla 0.64.0; forma nuova
// dalla 0.65.0).
//
// Ogni area, a fine giro, scrive una riga nella lista GiriEsiti; la funzione
// `giri` (funzioni/src/giri.js) dà l'ultima corsa di ogni giro.
//
// Dalla 0.65.0 (Francesco, 10/12/2026 alle 17:3x: Giri «1 · tutti i giri, per
// PC»; forma nel master DESIGN.md, «Home per aree», riquadro «Giri»):
//   - in testa «Chiede attenzione · N»: i giri finiti in errore, senza esito o senza
//     programma, col motivo in una riga;
//   - sotto, un gruppo per PC («PC 24/7 · N», «PC di Francesco · N»): ogni giro
//     col quadrato d'esito (✓ «Gira bene», ! «Con avvisi», ✕ «Errore», «Senza esito»
//     o «Senza programma»), il nome e ›; dalla 0.65.1 ogni riga si apre sul dettaglio
//     dell'ultima corsa. N conta le righe del gruppo: un PC senza righe non si mostra;
//   - in fondo «Esiti scritti dai giri · aggiornato alle …»;
//   - senza esiti: «Nessun giro ha ancora scritto il suo esito.».
// Quando un giro è «Senza esito» lo dice la funzione (`nonPartito`, `motivo`, `entro`):
// la regola è una sola, in funzioni/src/attese-giri.js, la stessa della notifica. Prima
// l'app ne aveva una sua, diversa da quella della funzione.
//
// POSTO LASCIATO (la lista oggi non li ha; vedi il ritorno della 0.65.0):
//   - `pc`      su quale PC gira il giro («PC 24/7», «PC di Francesco»): arriva
//               dall'elenco dei giri attesi; senza, il giro sta in «PC non indicato»;
//   - `orario`  l'ora della partenza prevista («07:30»): con, la cadenza si
//               legge «ogni giorno alle 07:30»; senza, «ogni giorno»;
//   - `avvisi`  quanti avvisi ha lasciato la corsa: con, «Con avvisi · 3».
// Quando la funzione li darà, l'app li usa senza altre modifiche.
//
// Indirizzo e codice: quelli delle segnalazioni, con `giri` al posto di
// `segnalazioni-elenco`, come il SAL; la richiesta porta la firma del
// dispositivo. Niente copie sul dispositivo: la risposta vive nella vista.
import { accessoServer } from './storico-server.js';
import { fetchFunzioni } from './ripresa.js';
import { chiaveTelefono, firmaConTelefono, chiaveSupportata } from './chiave-telefono.js';
import { testoDaFirmare, nuovoNonce, comeDalServer } from './firma.js';
import { registrato, moduloAcceso } from './accesso.js';
import { scappaHtml } from './impostazioni.js';

const SCADENZA_MS = 30000;
// Master: «Al massimo tre righe per parte, poi “Altri N …›”». Vale in Home; se ne resta fuori
// una sola si mostra quella, che occupa lo stesso posto (Designer, 22/12/2026).
export const RIGHE_GIRI = 3;
const CADENZA_PREDEFINITA_ORE = 24;

export const STATI_GIRO = {
  bene: { parola: 'Gira bene', segno: '✓', classe: 'gir-bene', livello: 'normale' },
  avvisi: { parola: 'Con avvisi', segno: '!', classe: 'gir-avvisi', livello: 'attenzione' },
  // Si dice solo ciò che si sa: l'esito non è arrivato, non che il giro non è partito.
  // Le stesse parole della notifica (funzioni/src/controllo-giri.js).
  senzaEsito: { parola: 'Senza esito', segno: '✕', classe: 'gir-errore', livello: 'ferma' },
  senzaProgramma: { parola: 'Senza programma', segno: '✕', classe: 'gir-errore', livello: 'ferma' },
  errore: { parola: 'Errore', segno: '✕', classe: 'gir-errore', livello: 'ferma' },
};

const cadenzaDi = g => {
  const c = Number(g && g.cadenzaOre);
  return Number.isFinite(c) && c > 0 ? c : CADENZA_PREDEFINITA_ORE;
};
const ms = adesso => (adesso instanceof Date ? adesso.getTime() : Number(adesso));

// Lo stato a video: Errore (la corsa si è fermata), Senza esito, Senza programma, Con
// avvisi (anche un esito che non si legge), Gira bene.
export function statoAVideo(g) {
  if (g.esito === 'Fermo') return 'errore';
  if (g.nonPartito === true) return g.motivo === 'senzaProgramma' ? 'senzaProgramma' : 'senzaEsito';
  if (g.esito === 'Ok') return 'bene';
  return 'avvisi';
}
export const chiedeAttenzione = g => STATI_GIRO[statoAVideo(g)].livello === 'ferma';

export function parolaStato(g) {
  const s = statoAVideo(g);
  const n = Number(g.avvisi);
  return s === 'avvisi' && Number.isFinite(n) && n > 0 ? `Con avvisi · ${n}` : STATI_GIRO[s].parola;
}

// «oggi alle 08:12», «ieri alle 22:40», «domani alle 06:00», «il 08/12 alle 21:05».
export function quando(iso, adesso = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const a = new Date(ms(adesso));
  const ore = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const giorno = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((giorno(a) - giorno(d)) / 86400000);
  if (diff === 0) return `oggi alle ${ore}`;
  if (diff === 1) return `ieri alle ${ore}`;
  if (diff === -1) return `domani alle ${ore}`;
  return `il ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} alle ${ore}`;
}

// La cadenza in parole: «ogni giorno alle 07:30», «ogni giorno», «ogni ora»,
// «ogni 5 minuti», «ogni settimana». Sopra le 24 ore, tranne la settimana, testo vuoto: «ogni 8760 ore» non dice niente a
// chi legge. «Non è partito» si calcola lo stesso sull'intervallo vero (nonEPartito).
export function ogniQuanto(ore, orario = '') {
  const alle = /^\d{1,2}:\d{2}$/.test(String(orario || '')) ? ` alle ${String(orario).padStart(5, '0')}` : '';
  if (ore < 1) { const m = Math.round(ore * 60); return m === 1 ? 'ogni minuto' : `ogni ${m} minuti`; }
  if (ore === 24) return `ogni giorno${alle}`;
  if (ore === 168) return `ogni settimana${alle}`;
  if (ore > 24) return '';
  if (ore === 1) return 'ogni ora';
  return `ogni ${String(Math.round(ore * 10) / 10).replace('.', ',')} ore`;
}

// Il PC del giro, nei nomi di Francesco (04/12/2026: «questo è il PC di
// Francesco e l'altro è il PC 24/7»). Senza dato: «PC non indicato».
export const SENZA_PC = 'PC non indicato';
export function nomePc(v) {
  const t = String(v || '').trim();
  if (!t) return SENZA_PC;
  if (/24\s*\/?\s*7/.test(t) || /assistente/i.test(t)) return 'PC 24/7';
  if (/francesco/i.test(t)) return 'PC di Francesco';
  return t;
}
const ORDINE_PC = ['PC 24/7', 'PC di Francesco'];
const postoPc = p => {
  if (ORDINE_PC.includes(p)) return ORDINE_PC.indexOf(p);
  return p === SENZA_PC ? 99 : 50;
};

// Il motivo in una riga, per chi chiede attenzione: le frasi della notifica.
export function motivo(g, adesso) {
  const s = statoAVideo(g);
  if (s === 'senzaProgramma') return 'Non ha più nessuna partenza in programma.';
  if (s === 'senzaEsito') {
    const quandoEntro = quando(g.entro, adesso);
    const doveva = `L'esito doveva arrivare${quandoEntro ? ` entro ${quandoEntro}` : ''}`;
    return g.motivo === 'maiPartito' ? `${doveva}. Non ha mai scritto un esito.` : `${doveva} e non è arrivato.`;
  }
  return g.daFare || g.riepilogo || 'La corsa si è fermata con un errore.';
}

// I dati dell'ultima corsa, nella riga aperta: «Ultima corsa oggi alle 06:04 · PC 24/7 ·
// ogni giorno alle 06:00». Lo stato no: sta già a destra (Designer, 22/12/2026).
export function corsaInParole(g, adesso) {
  const corsa = g.inizio ? quando(g.inizio, adesso) : '';
  // Di chi non ha mai scritto non si sa se ha corso: lo dice già il motivo.
  const ultima = corsa ? `Ultima corsa ${corsa}` : (g.motivo === 'maiPartito' ? '' : 'Ultima corsa non indicata');
  // Un giro senza cadenza ha le partenze in elenco: si dice la prossima, non «ogni giorno».
  const prossima = g.prossima ? quando(g.prossima, adesso) : '';
  const cadenza = g.cadenzaOre === null ? (prossima && `prossima corsa ${prossima}`) : ogniQuanto(cadenzaDi(g), g.orario);
  // «PC non indicato» non si scrive mai (Designer, 19/12/2026, n. 43): se il PC non è noto, non c'è niente.
  const pc = nomePc(g.pc) === SENZA_PC ? '' : nomePc(g.pc);
  const riga = [ultima, pc, cadenza].filter(Boolean).join(' · ');
  return riga.charAt(0).toUpperCase() + riga.slice(1);
}

// La freccia è disegnata, non scritta: il segno «›» non sta al centro della sua casella, quindi
// chiusa restava più in basso della parola e aperta si spostava (Designer, 22/12/2026).
const FRECCIA = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M5.5 3L10.5 8L5.5 13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const pluraleGiri = n => (n === 1 ? '1 giro' : `${n} giri`);
export function riassuntoGiri(giri) {
  if (giri.length === 0) return 'nessun esito scritto';
  const k = giri.filter(chiedeAttenzione).length;
  if (k === 0) return `${pluraleGiri(giri.length)} · nessuno chiede attenzione`;
  return `${pluraleGiri(giri.length)} · ${k} ${k === 1 ? 'chiede' : 'chiedono'} attenzione`;
}

// Dalla 0.73.0 (Designer, 19/12/2026, n. 70 e 43): in Home ogni giro è UNA riga alta 56 —
// quadrato d'esito, nome (16 semibold), esito a destra e › —; la riga di un giro che non va
// ha il ✕ e l'esito in app-errore. Cadenza, ultima corsa, PC (se è noto), la causa e cosa fare
// stanno nella scheda che si apre al tocco, una volta sola: prima il perché, poi i dati.
function rigaGiro(g, adesso) {
  const s = statoAVideo(g);
  const st = STATI_GIRO[s];
  const guasto = chiedeAttenzione(g);
  // Dalla 0.65.1 (Designer, 10/12/2026 19:15, punto 7: «o tutte le righe si
  // aprono, o nessuna») ogni riga si apre con ›. Una vista della storia del
  // giro non c'è (la funzione `giri` dà solo l'ultima corsa): la riga si apre
  // sul dettaglio dell'ultima corsa (giorno e ora, PC, cadenza) e, se
  // ci sono, sul riepilogo e sul «Da fare» scritti dal giro.
  // La causa e cosa fare, UNA volta sola: se il motivo ripete il riepilogo o il «Da fare»
  // del giro, quelli non si ripetono.
  const causa = guasto ? motivo(g, adesso) : '';
  const note = [
    g.riepilogo && g.riepilogo !== causa ? `<p class="gir-nota">${scappaHtml(g.riepilogo)}</p>` : '',
    g.daFare && g.daFare !== causa ? `<p class="gir-nota gir-dafare"><strong>Da fare:</strong> ${scappaHtml(g.daFare)}</p>` : '',
  ].join('');
  const corsa = corsaInParole(g, adesso);
  const dettaglio = `${causa ? `<p class="gir-motivo">${scappaHtml(causa)}</p>` : ''}${corsa ? `<p class="gir-nota gir-corsa">${scappaHtml(corsa)}</p>` : ''}${note || (causa ? '' : '<p class="gir-nota">Il giro non ha lasciato note.</p>')}`;
  const testa = `
          <span class="gir-segno ${st.classe}" aria-hidden="true">${st.segno}</span>
          <span class="rie-corpo">
            <span class="rie-titolo">${scappaHtml(g.giro)}</span>
          </span>
          <span class="gir-esito">${scappaHtml(parolaStato(g))}</span>`;
  const corpo = `<details class="gir-voce"><summary class="rie-riga gir-riga rie-${st.livello}" data-stato="${s}">${testa}
          <span class="rie-freccia gir-apri" aria-hidden="true">${FRECCIA}</span></summary><div class="gir-dettaglio">${dettaglio}</div></details>`;
  return `<li class="gir-elemento">${corpo}</li>`;
}

function parteGiri({ id, titolo, righe, adesso, tutte }) {
  if (righe.length === 0) return '';
  // Un gruppo senza titolo (il PC non è noto e non c'è altro gruppo): niente testata.
  const testa = titolo ? `<h3 class="gir-parte-testa">${scappaHtml(titolo)} <span class="rie-punto">·</span> <span class="rie-conta">${righe.length}</span></h3>` : '';
  const quante = tutte || righe.length === RIGHE_GIRI + 1 ? righe.length : RIGHE_GIRI;
  const visibili = righe.slice(0, quante);
  const resto = righe.slice(quante);
  return `
      <div class="gir-parte" id="${id}">
        ${testa}
        <ul class="rie-elenco">${visibili.map(g => rigaGiro(g, adesso)).join('')}</ul>
        ${resto.length > 0 ? `<details class="gir-altri"><summary><span>Altri ${resto.length} giri</span><span class="rie-freccia gir-apri" aria-hidden="true">${FRECCIA}</span></summary><ul class="rie-elenco">${resto.map(g => rigaGiro(g, adesso)).join('')}</ul></details>` : ''}
      </div>`;
}

const orario = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// `tutte`: nessuna riga nascosta, per la pagina «Giri» (chi tocca la notifica può cercare
// proprio il giro che resterebbe fuori).
export function riquadroGiri(dati, adessoDato, { tutte = false } = {}) {
  const giri = Array.isArray(dati && dati.giri) ? dati.giri.filter(g => g && g.giro) : [];
  let adesso = adessoDato ? new Date(ms(adessoDato)) : null;
  if (!adesso) adesso = dati && dati.adesso && !Number.isNaN(Date.parse(dati.adesso)) ? new Date(dati.adesso) : new Date();
  const riassunto = riassuntoGiri(giri);
  if (giri.length === 0) {
    return `
    <section class="rie-riquadro gir-riquadro" id="riquadro-giri" data-riassunto="${scappaHtml(riassunto)}">
      <p class="gir-vuoto tenue">Nessun giro ha ancora scritto il suo esito.</p>
    </section>`;
  }
  const perNome = (a, b) => String(a.giro).localeCompare(String(b.giro), 'it');
  const PESO = { errore: 0, senzaEsito: 1, senzaProgramma: 2, avvisi: 3, bene: 4 };
  const gravita = g => PESO[statoAVideo(g)];
  const attenzione = giri.filter(chiedeAttenzione).sort((a, b) => gravita(a) - gravita(b) || perNome(a, b));
  // Chi chiede attenzione sta già in testa: sotto il suo PC non si ripete e non si conta.
  const altri = giri.filter(g => !attenzione.includes(g));
  const pcs = [...new Set(altri.map(g => nomePc(g.pc)))].sort((a, b) => postoPc(a) - postoPc(b) || a.localeCompare(b, 'it'));
  const gruppi = pcs.map((pc, i) => {
    const righe = altri.filter(g => nomePc(g.pc) === pc).sort((a, b) => gravita(a) - gravita(b) || perNome(a, b));
    // «PC non indicato» non si scrive: il gruppo dei giri senza PC non ha titolo se è l'unico,
    // «Altri giri» se ce ne sono altri.
    const titolo = pc !== SENZA_PC ? pc : (pcs.length > 1 ? 'Altri giri' : '');
    return parteGiri({
      id: `giri-pc-${i}`, titolo, righe, adesso, tutte,
    });
  }).join('');
  return `
    <section class="rie-riquadro gir-riquadro" id="riquadro-giri" data-riassunto="${scappaHtml(riassunto)}">
      ${parteGiri({
    id: 'giri-attenzione', titolo: 'Chiede attenzione', righe: attenzione, adesso, tutte,
  })}
      ${gruppi}
      <p class="gir-piede">Esiti scritti dai giri · aggiornato alle ${orario(adesso)}</p>
    </section>`;
}

function indirizzoGiri() {
  const a = accessoServer();
  if (!a) return null;
  let url;
  try { url = new URL(a.indirizzo); } catch { return null; }
  if (!/\/segnalazioni-elenco\/?$/.test(url.pathname)) return null;
  url.pathname = url.pathname.replace(/segnalazioni-elenco\/?$/, 'giri');
  return { indirizzo: url.toString(), token: a.token };
}

// Una chiamata firmata alla funzione `giri`. Restituisce { esito, ... } o
// { esito: 'rete' | 'non_configurato' | … } senza lanciare.
export async function chiamaGiri(azione = 'stato') {
  const dove = indirizzoGiri();
  if (!dove) return { esito: 'non_configurato' };
  if (!chiaveSupportata()) return { esito: 'chiave_non_supportata' };
  const chiave = await chiaveTelefono();
  if (!chiave) return { esito: 'telefono_sconosciuto' };
  const corpo = {
    token: dove.token, azione, impronta: chiave.impronta, istante: Date.now(), nonce: nuovoNonce(), parametri: comeDalServer({}),
  };
  corpo.firma = await firmaConTelefono(testoDaFirmare(corpo));
  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), SCADENZA_MS);
  try {
    const r = await fetchFunzioni(dove.indirizzo, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), cache: 'no-store', signal: controllo.signal,
    });
    if (r.status === 404) return { esito: 'funzione_assente' };
    const dati = await r.json().catch(() => null);
    return dati && typeof dati === 'object' ? dati : { esito: 'inatteso' };
  } catch {
    return { esito: navigator.onLine === false ? 'rete' : 'non_raggiungibile' };
  } finally {
    clearTimeout(timer);
  }
}

// Gli esiti per cui l'area non si mostra: chi non amministra, un'app senza le
// funzioni configurate o una funzione non ancora distribuita, la lista che non
// c'è ancora.
const SENZA_RIQUADRO = ['non_amministra', 'modulo_spento', 'non_configurato', 'chiave_non_supportata', 'telefono_sconosciuto', 'funzione_assente', 'dispositivo_non_registrato', 'lista_non_trovata'];

const NON_LETTO = 'Lo stato dei giri non si legge ora: riprova tra poco. Se si ripete, avvisa Francesco.';

// Per la Home: un «modulo» della shell che disegna nell'area «Giri».
// Risponde `false`: non conta per «Niente tocca a te».
export const riquadroGiriHome = {
  id: 'giri',
  zoneDaPc: ['girato'],
  async inCima(el) {
    // Dalla 0.66.7: chi ha il modulo Decisioni (non più chi amministra).
    if (!(registrato() && moduloAcceso('decisioni'))) { el.innerHTML = ''; return false; }
    const r = await chiamaGiri('stato');
    if (!el.isConnected) return false;
    if (r.esito === 'ok') {
      el.innerHTML = riquadroGiri(r);
    } else if (SENZA_RIQUADRO.includes(r.esito)) {
      el.innerHTML = '';
    } else {
      el.innerHTML = `
    <section class="rie-riquadro gir-riquadro" id="riquadro-giri" data-riassunto="stato non letto">
      <p class="gir-vuoto tenue">${NON_LETTO}</p>
    </section>`;
    }
    return false;
  },
};

// Nella pagina un riquadro nascosto non si può lasciare: si dice il caso.
const DA_REGISTRARE = 'Questo dispositivo non è registrato: registralo dalle Impostazioni, poi riapri questa pagina.';
const FRASI_PAGINA = {
  rete: 'Sei senza rete: lo stato dei giri si legge appena torna.',
  modulo_spento: 'Lo stato dei giri lo vede chi ha il modulo Decisioni.',
  non_amministra: 'Lo stato dei giri lo vede chi ha il modulo Decisioni.',
  telefono_sconosciuto: DA_REGISTRARE,
  dispositivo_non_registrato: DA_REGISTRARE,
  chiave_non_supportata: 'Questo browser non può registrarsi: apri l’app con un browser aggiornato.',
  non_configurato: 'L’app non è configurata su questo dispositivo: aprila dal link di configurazione.',
  funzione_assente: 'Il server non ha ancora lo stato dei giri: serve l’aggiornamento delle funzioni.',
  lista_non_trovata: 'Gli esiti dei giri non si trovano sul server: va controllato dove sono scritti.',
};

// La pagina «Giri» (`#/giri`): lo stesso riquadro della Home, da solo e con tutte le righe. Ci porta il tocco
// sulla notifica di un giro fermo; al telefono la Home ha solo le tessere (Francesco,
// 15/12/2026), quindi senza questa pagina il tocco non mostrerebbe niente.
export async function vistaGiri(el) {
  el.innerHTML = '<p class="tenue">Leggo lo stato dei giri…</p>';
  const mostra = testo => { el.innerHTML = `<section class="rie-riquadro gir-riquadro"><p class="gir-vuoto tenue">${testo}</p></section>`; };
  if (!(registrato() && moduloAcceso('decisioni'))) { mostra('Lo stato dei giri lo vede chi ha il modulo Decisioni.'); return; }
  const r = await chiamaGiri('stato');
  if (!el.isConnected) return;
  if (r.esito === 'ok') el.innerHTML = riquadroGiri(r, undefined, { tutte: true });
  else mostra(FRASI_PAGINA[r.esito] || NON_LETTO);
}
