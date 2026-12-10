// Il riquadro «Giri» della Home da PC, per chi amministra (dalla 0.64.0,
// consegna 0.64.0 parte B §1).
//
// Ogni area, a fine giro, scrive una riga nella lista GiriEsiti; la funzione
// `giri` (funzioni/src/giri.js) dà l'ultima corsa di ogni giro e dice quali
// sono da guardare. Qui una riga per giro: il giro in parole, l'area, quando ha
// girato l'ultima volta, cosa ha fatto e cosa ha lasciato da fare. In rosso i
// giri fermi o non partiti da più del previsto.
//
// Testi del Designer (passaggio 0.64.0, §8, 10/12/2026 09:41): a video
// «Andato bene», «Da guardare», «Fermo», ognuno con icona e parola (nella lista
// restano Ok / Con avvisi / Fermo); il giro in parole, mai col codice; il
// riquadro si chiama «Giri · 2 da guardare» oppure «Giri · tutto a posto».
//
// Indirizzo e codice: quelli delle segnalazioni, con `giri` al posto di
// `segnalazioni-elenco`, come il SAL; la richiesta porta la firma del
// dispositivo. Niente copie sul dispositivo: la risposta vive nella vista.
import { accessoServer } from './storico-server.js';
import { chiaveTelefono, firmaConTelefono, chiaveSupportata } from './chiave-telefono.js';
import { testoDaFirmare, nuovoNonce, comeDalServer } from './firma.js';
import { amministra } from './accesso.js';
import { scappaHtml } from './impostazioni.js';

const SCADENZA_MS = 30000;
// Righe a video: tutte quelle da guardare, e le altre fino a questo numero; le
// rimanenti in «Altri N andati bene».
export const RIGHE_GIRI = 8;

export const STATI_GIRO = {
  bene: { parola: 'Andato bene', classe: 'gir-bene', livello: 'normale' },
  guarda: { parola: 'Da guardare', classe: 'gir-guarda', livello: 'attenzione' },
  fermo: { parola: 'Fermo', classe: 'gir-fermo', livello: 'ferma' },
};
const ICONE = {
  bene: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  guarda: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 2.5L18.5 17h-17z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M10 8v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="14.6" r="1.1" fill="currentColor"/></svg>',
  fermo: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="2"/><rect x="7" y="7" width="6" height="6" rx="1" fill="currentColor"/></svg>',
};

// Lo stato a video di un giro: Fermo (o non partito da più del previsto),
// Da guardare (con avvisi, o esito che non si legge), Andato bene.
export function statoAVideo(g) {
  if (g.esito === 'Fermo' || g.nonPartito) return 'fermo';
  if (g.esito === 'Ok') return 'bene';
  return 'guarda';
}

export function titoloGiri(daGuardare) {
  return daGuardare > 0 ? `Giri · ${daGuardare} da guardare` : 'Giri · tutto a posto';
}

// «oggi alle 08:12», «ieri alle 22:40», «il 08/12 alle 21:05».
export function quando(iso, adesso = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const ore = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const giorno = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((giorno(adesso) - giorno(d)) / 86400000);
  if (diff === 0) return `oggi alle ${ore}`;
  if (diff === 1) return `ieri alle ${ore}`;
  return `il ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} alle ${ore}`;
}

export function ogniQuanto(ore) {
  if (ore < 1) { const m = Math.round(ore * 60); return m === 1 ? 'ogni minuto' : `ogni ${m} minuti`; }
  if (ore === 24) return 'una volta al giorno';
  if (ore === 168) return 'una volta alla settimana';
  return ore === 1 ? 'ogni ora' : `ogni ${String(Math.round(ore * 10) / 10).replace('.', ',')} ore`;
}

function rigaGiro(g, adesso) {
  const s = statoAVideo(g);
  const st = STATI_GIRO[s];
  const ultima = `${scappaHtml(g.area)} · ultima corsa ${quando(g.inizio, adesso)}`;
  const nonPartito = g.nonPartito ? ` · non è ripartito: previsto ${ogniQuanto(g.cadenzaOre)}` : '';
  return `
      <li>
        <div class="rie-riga gir-riga rie-${st.livello}" data-stato="${s}">
          <span class="rie-corpo">
            <span class="rie-titolo">${scappaHtml(g.giro)}</span>
            <span class="rie-sotto tenue">${ultima}${nonPartito}</span>
            ${g.riepilogo ? `<span class="gir-nota">${scappaHtml(g.riepilogo)}</span>` : ''}
            ${g.daFare ? `<span class="gir-nota gir-dafare"><strong>Da fare:</strong> ${scappaHtml(g.daFare)}</span>` : ''}
          </span>
          <span class="gir-stato ${st.classe}">${ICONE[s]}<span>${st.parola}</span></span>
        </div>
      </li>`;
}

export function riquadroGiri(dati, adesso = new Date()) {
  const giri = Array.isArray(dati && dati.giri) ? dati.giri : [];
  if (giri.length === 0) {
    return `
    <section class="rie-riquadro gir-riquadro" id="riquadro-giri">
      <div class="rie-testa"><h2>Giri</h2></div>
      <p class="gir-vuoto tenue">Nessun giro ha ancora scritto il suo esito.</p>
    </section>`;
  }
  const daGuardare = giri.filter(g => statoAVideo(g) !== 'bene');
  const bene = giri.filter(g => statoAVideo(g) === 'bene');
  const visibili = [...daGuardare, ...bene.slice(0, Math.max(0, RIGHE_GIRI - daGuardare.length))];
  const altri = giri.length - visibili.length;
  return `
    <section class="rie-riquadro gir-riquadro" id="riquadro-giri">
      <div class="rie-testa"><h2>${scappaHtml(titoloGiri(daGuardare.length))}</h2></div>
      <ul class="rie-elenco">${visibili.map(g => rigaGiro(g, adesso)).join('')}</ul>
      ${altri > 0 ? `<details class="gir-altri"><summary>${altri === 1 ? 'Un altro giro andato bene' : `Altri ${altri} giri andati bene`}</summary><ul class="rie-elenco">${giri.filter(g => !visibili.includes(g)).map(g => rigaGiro(g, adesso)).join('')}</ul></details>` : ''}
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
    const r = await fetch(dove.indirizzo, {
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

// Gli esiti per cui il riquadro non si mostra: chi non amministra, un'app
// senza le funzioni configurate o una funzione non ancora distribuita.
// Dalla 0.64.0 anche la lista che non c'è ancora (prima che Francesco la crei):
// l'app può uscire prima delle liste senza una riga d'errore in Home.
const SENZA_RIQUADRO = ['non_amministra', 'non_configurato', 'chiave_non_supportata', 'telefono_sconosciuto', 'funzione_assente', 'dispositivo_non_registrato', 'lista_non_trovata'];

// Per la Home da PC: un «modulo» della shell che disegna nella zona di destra.
// Risponde `false`: non conta per «Niente tocca a te».
export const riquadroGiriHome = {
  id: 'giri',
  zoneDaPc: ['girato'],
  async inCima(el) {
    if (!amministra()) { el.innerHTML = ''; return false; }
    const r = await chiamaGiri('stato');
    if (r.esito === 'ok') {
      el.innerHTML = riquadroGiri(r);
    } else if (SENZA_RIQUADRO.includes(r.esito)) {
      el.innerHTML = '';
    } else {
      el.innerHTML = `
    <section class="rie-riquadro gir-riquadro" id="riquadro-giri">
      <div class="rie-testa"><h2>Giri</h2></div>
      <p class="gir-vuoto tenue">Lo stato dei giri non si legge ora: riprova tra poco. Se si ripete, avvisa Francesco.</p>
    </section>`;
    }
    return false;
  },
};
