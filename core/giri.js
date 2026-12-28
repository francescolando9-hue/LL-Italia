// L'area «Giri» della Home, per chi amministra (dalla 0.64.0; forma nuova
// dalla 0.65.0).
//
// Ogni area, a fine giro, scrive una riga nella lista GiriEsiti; la funzione
// `giri` (funzioni/src/giri.js) dà l'ultima corsa di ogni giro.
//
// Dalla 0.65.0 (Francesco, 10/12/2026 alle 17:3x: Giri «1 · tutti i giri, per
// PC»; forma nel master DESIGN.md, «Home per aree», riquadro «Giri»):
//   - in testa «Chiede attenzione · N»: i giri che non sono partiti o che sono
//     finiti in errore, col motivo in una riga;
//   - sotto, un gruppo per PC («PC 24/7 · N», «PC di Francesco · N»): ogni giro
//     col quadrato d'esito (✓ «Gira bene», ! «Con avvisi», ✕ «Non è partito» o
//     «Errore»), il nome, la cadenza in parole, l'ultima corsa e ›; dalla 0.65.1
//     ogni riga si apre sul dettaglio dell'ultima corsa;
//   - in fondo «Esiti scritti dai giri · aggiornato alle …»;
//   - senza esiti: «Nessun giro ha ancora scritto il suo esito.».
// Un giro «Non è partito» quando l'ultima corsa è più vecchia della sua cadenza
// più 30 minuti (consegna 0.65.0, punto 10): lo calcola l'app dalla cadenza che
// il giro scrive, sull'ora data dalla funzione.
//
// POSTO LASCIATO (la lista oggi non li ha; vedi il ritorno della 0.65.0):
//   - `pc`      su quale PC gira il giro («PC 24/7», «PC di Francesco»): senza,
//               il giro sta in «PC non indicato»;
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
// Master: «Al massimo tre righe per parte, poi “Altri N …›”».
export const RIGHE_GIRI = 3;
export const MARGINE_NON_PARTITO_MS = 30 * 60 * 1000;
const CADENZA_PREDEFINITA_ORE = 24;

export const STATI_GIRO = {
  bene: { parola: 'Gira bene', segno: '✓', classe: 'gir-bene', livello: 'normale' },
  avvisi: { parola: 'Con avvisi', segno: '!', classe: 'gir-avvisi', livello: 'attenzione' },
  nonPartito: { parola: 'Non è partito', segno: '✕', classe: 'gir-errore', livello: 'ferma' },
  errore: { parola: 'Errore', segno: '✕', classe: 'gir-errore', livello: 'ferma' },
};

const cadenzaDi = g => {
  const c = Number(g && g.cadenzaOre);
  return Number.isFinite(c) && c > 0 ? c : CADENZA_PREDEFINITA_ORE;
};
const ms = adesso => (adesso instanceof Date ? adesso.getTime() : Number(adesso));

// L'ultima corsa è più vecchia della cadenza più 30 minuti.
export function nonEPartito(g, adesso = Date.now()) {
  const t = Date.parse(g && g.inizio);
  if (!Number.isFinite(t)) return false;
  return ms(adesso) - t > cadenzaDi(g) * 3600000 + MARGINE_NON_PARTITO_MS;
}

// Lo stato a video: Errore (la corsa si è fermata), Non è partito, Con avvisi
// (anche un esito che non si legge), Gira bene.
export function statoAVideo(g, adesso = Date.now()) {
  if (g.esito === 'Fermo') return 'errore';
  if (nonEPartito(g, adesso)) return 'nonPartito';
  if (g.esito === 'Ok') return 'bene';
  return 'avvisi';
}
export const chiedeAttenzione = (g, adesso) => ['errore', 'nonPartito'].includes(statoAVideo(g, adesso));

export function parolaStato(g, adesso) {
  const s = statoAVideo(g, adesso);
  const n = Number(g.avvisi);
  return s === 'avvisi' && Number.isFinite(n) && n > 0 ? `Con avvisi · ${n}` : STATI_GIRO[s].parola;
}

// «oggi alle 08:12», «ieri alle 22:40», «il 08/12 alle 21:05».
export function quando(iso, adesso = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const a = new Date(ms(adesso));
  const ore = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const giorno = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((giorno(a) - giorno(d)) / 86400000);
  if (diff === 0) return `oggi alle ${ore}`;
  if (diff === 1) return `ieri alle ${ore}`;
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

// Il motivo in una riga, per chi chiede attenzione.
export function motivo(g, adesso) {
  if (statoAVideo(g, adesso) === 'nonPartito') {
    const limite = new Date(Date.parse(g.inizio) + cadenzaDi(g) * 3600000 + MARGINE_NON_PARTITO_MS);
    return `Doveva ripartire entro ${quando(limite, adesso)} e non ha scritto l'esito.`;
  }
  return g.daFare || g.riepilogo || 'La corsa si è fermata con un errore.';
}

// Il dettaglio dell'ultima corsa, nella riga aperta: «Ultima corsa il
// 10/12/2026 alle 06:04 · PC 24/7 · ogni giorno alle 06:00 · Gira bene.».
export function corsaInParole(g, adesso) {
  const d = new Date(g && g.inizio);
  const due = x => String(x).padStart(2, '0');
  const ultima = Number.isNaN(d.getTime()) ? 'Ultima corsa non indicata'
    : `Ultima corsa il ${due(d.getDate())}/${due(d.getMonth() + 1)}/${d.getFullYear()} alle ${due(d.getHours())}:${due(d.getMinutes())}`;
  // «PC non indicato» non si scrive mai (Designer, 19/12/2026, n. 43): se il PC non è noto, non c'è niente.
  const pc = nomePc(g.pc) === SENZA_PC ? '' : nomePc(g.pc);
  return `${[ultima, pc, ogniQuanto(cadenzaDi(g), g.orario), parolaStato(g, adesso)].filter(Boolean).join(' · ')}.`;
}

const pluraleGiri = n => (n === 1 ? '1 giro' : `${n} giri`);
export function riassuntoGiri(giri, adesso) {
  if (giri.length === 0) return 'nessun esito scritto';
  const k = giri.filter(g => chiedeAttenzione(g, adesso)).length;
  if (k === 0) return `${pluraleGiri(giri.length)} · nessuno chiede attenzione`;
  return `${pluraleGiri(giri.length)} · ${k} ${k === 1 ? 'chiede' : 'chiedono'} attenzione`;
}

// Dalla 0.73.0 (Designer, 19/12/2026, n. 70 e 43): in Home ogni giro è UNA riga alta 56 —
// quadrato d'esito, nome (16 semibold), esito a destra e › —; la riga di un giro che non va
// ha il ✕ e l'esito in app-errore. Cadenza, ultima corsa, PC (se è noto), la causa e cosa fare
// stanno nella scheda che si apre al tocco, una volta sola.
function rigaGiro(g, adesso) {
  const s = statoAVideo(g, adesso);
  const st = STATI_GIRO[s];
  const guasto = chiedeAttenzione(g, adesso);
  // Dalla 0.65.1 (Designer, 10/12/2026 19:15, punto 7: «o tutte le righe si
  // aprono, o nessuna») ogni riga si apre con ›. Una vista della storia del
  // giro non c'è (la funzione `giri` dà solo l'ultima corsa): la riga si apre
  // sul dettaglio dell'ultima corsa (giorno e ora, PC, cadenza, esito) e, se
  // ci sono, sul riepilogo e sul «Da fare» scritti dal giro.
  // La causa e cosa fare, UNA volta sola: se il motivo ripete il riepilogo o il «Da fare»
  // del giro, quelli non si ripetono.
  const causa = guasto ? motivo(g, adesso) : '';
  const note = [
    g.riepilogo && g.riepilogo !== causa ? `<p class="gir-nota">${scappaHtml(g.riepilogo)}</p>` : '',
    g.daFare && g.daFare !== causa ? `<p class="gir-nota gir-dafare"><strong>Da fare:</strong> ${scappaHtml(g.daFare)}</p>` : '',
  ].join('');
  const dettaglio = `<p class="gir-nota gir-corsa">${scappaHtml(corsaInParole(g, adesso))}</p>${causa ? `<p class="gir-motivo">${scappaHtml(causa)}</p>` : ''}${note || (causa ? '' : '<p class="gir-nota">Il giro non ha lasciato note.</p>')}`;
  const testa = `
          <span class="gir-segno ${st.classe}" aria-hidden="true">${st.segno}</span>
          <span class="rie-corpo">
            <span class="rie-titolo">${scappaHtml(g.giro)}</span>
          </span>
          <span class="gir-esito">${scappaHtml(parolaStato(g, adesso))}</span>`;
  const corpo = `<details class="gir-voce"><summary class="rie-riga gir-riga rie-${st.livello}" data-stato="${s}">${testa}
          <span class="rie-freccia gir-apri" aria-hidden="true">›</span></summary><div class="gir-dettaglio">${dettaglio}</div></details>`;
  return `<li class="gir-elemento">${corpo}</li>`;
}

function parteGiri({ id, titolo, numero, righe, adesso, conPc = false }) {
  // Un gruppo senza titolo (il PC non è noto e non c'è altro gruppo): niente testata.
  const testa = titolo ? `<h3 class="gir-parte-testa">${scappaHtml(titolo)} <span class="rie-punto">·</span> <span class="rie-conta">${numero}</span></h3>` : '';
  if (righe.length === 0) {
    // Un PC i cui giri chiedono tutti attenzione: il gruppo c'è, col numero,
    // ma senza righe (stanno già in testa).
    if (!numero || conPc || !titolo) return '';
    return `
      <div class="gir-parte" id="${id}">
        ${testa}
      </div>`;
  }
  const visibili = righe.slice(0, RIGHE_GIRI);
  const resto = righe.slice(RIGHE_GIRI);
  return `
      <div class="gir-parte" id="${id}">
        ${testa}
        <ul class="rie-elenco">${visibili.map(g => rigaGiro(g, adesso)).join('')}</ul>
        ${resto.length > 0 ? `<details class="gir-altri"><summary><span>${resto.length === 1 ? 'Un altro giro' : `Altri ${resto.length} giri`}</span><span class="rie-freccia" aria-hidden="true">›</span></summary><ul class="rie-elenco">${resto.map(g => rigaGiro(g, adesso)).join('')}</ul></details>` : ''}
      </div>`;
}

const orario = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function riquadroGiri(dati, adessoDato) {
  const giri = Array.isArray(dati && dati.giri) ? dati.giri.filter(g => g && g.giro) : [];
  let adesso = adessoDato ? new Date(ms(adessoDato)) : null;
  if (!adesso) adesso = dati && dati.adesso && !Number.isNaN(Date.parse(dati.adesso)) ? new Date(dati.adesso) : new Date();
  const riassunto = riassuntoGiri(giri, adesso);
  if (giri.length === 0) {
    return `
    <section class="rie-riquadro gir-riquadro" id="riquadro-giri" data-riassunto="${scappaHtml(riassunto)}">
      <p class="gir-vuoto tenue">Nessun giro ha ancora scritto il suo esito.</p>
    </section>`;
  }
  const perNome = (a, b) => String(a.giro).localeCompare(String(b.giro), 'it');
  const PESO = { errore: 0, nonPartito: 1, avvisi: 2, bene: 3 };
  const gravita = g => PESO[statoAVideo(g, adesso)];
  const attenzione = giri.filter(g => chiedeAttenzione(g, adesso)).sort((a, b) => gravita(a) - gravita(b) || perNome(a, b));
  const pcs = [...new Set(giri.map(g => nomePc(g.pc)))].sort((a, b) => postoPc(a) - postoPc(b) || a.localeCompare(b, 'it'));
  const gruppi = pcs.map((pc, i) => {
    const tutti = giri.filter(g => nomePc(g.pc) === pc);
    // Chi chiede attenzione sta già in testa: qui conta, ma non si ripete.
    const righe = tutti.filter(g => !attenzione.includes(g)).sort((a, b) => gravita(a) - gravita(b) || perNome(a, b));
    // «PC non indicato» non si scrive: il gruppo dei giri senza PC non ha titolo se è l'unico,
    // «Altri giri» se ce ne sono altri.
    const titolo = pc !== SENZA_PC ? pc : (pcs.length > 1 ? 'Altri giri' : '');
    return parteGiri({
      id: `giri-pc-${i}`, titolo, numero: tutti.length, righe, adesso,
    });
  }).join('');
  return `
    <section class="rie-riquadro gir-riquadro" id="riquadro-giri" data-riassunto="${scappaHtml(riassunto)}">
      ${parteGiri({
    id: 'giri-attenzione', titolo: 'Chiede attenzione', numero: attenzione.length, righe: attenzione, adesso, conPc: true,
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
      <p class="gir-vuoto tenue">Lo stato dei giri non si legge ora: riprova tra poco. Se si ripete, avvisa Francesco.</p>
    </section>`;
    }
    return false;
  },
};
