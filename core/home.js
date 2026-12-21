// Home/launcher della shell.
//
// Dalla 0.43.0 un modulo può dichiarare `inCima(el)`: la home gli dà un
// riquadro e il modulo ci disegna quello che chi apre l'app deve vedere subito.
// Il modulo decide se disegnare qualcosa; la shell non sa cosa ci finisce dentro.
//
// Dalla 0.63.0 (consegna §11) la Home da PC è il RIEPILOGO della persona, in
// tre zone (vedi sotto). Dalla 0.65.0 la Home è PER AREE (Francesco,
// 10/12/2026 alle 17:3x: «B · una scheda per area», colori «Sì, come
// proposti»; forma nel master DESIGN.md, «Home per aree»): ogni area è un
// riquadro solo, con la fascia e l'etichetta nel suo colore, e dentro le parti
// che i moduli disegnano. Un'area che per la persona non ha niente non si
// mostra; se nessuna ha niente, «Niente tocca a te».
//
// Dalla 0.66.5 l'app ha DUE FORME, con un solo codice e la soglia dei 1024 px
// di `schermo.js` (Francesco, 15/12/2026: «Sì, una app con due forme»; il
// telefono serve ai gesti di cantiere, il PC al riepilogo e al controllo).
//   - Da PC (≥ 1024 px): la Home per aree, com'era nella 0.66.3.
//   - Al telefono (< 1024 px): SOLO le tessere dei moduli della persona, senza
//     riquadri e senza riassunti (Francesco, 15/12/2026: «quel recap per sezione
//     nella sola versione PC e non in quella mobile che rimane dispersiva»; nel
//     riquadro «Solo i moduli, a tessere», che cambia la sua scelta del 10/12).
//     Al telefono la Home non chiama `inCima` di nessun modulo: niente letture
//     dalle funzioni per riquadri che nessuno vede.
// Passando i 1024 px la Home si ridisegna nella forma giusta (`core/app.js`,
// `alCambioDiSchermo`).
import { scappaHtml } from './impostazioni.js';
import { daPc } from './schermo.js';
import { riquadroGiriHome } from './giri.js';
import { numeroLetto, EVENTO_NUMERI } from './barra-moduli.js';

// --- Le zone dei moduli (dalla 0.63.0) ----------------------------------------------
// Francesco, 09/12/2026: «un riepilogo della mia situazione».
//   - 'tocca'    ciò che aspetta un'azione della persona;
//   - 'girato'   ciò che ha passato o girato ad altri, ancora aperto;
//   - 'cantieri' «Aperte nei tuoi cantieri».
// Un modulo che ha qualcosa da dire in Home da PC dichiara `zoneDaPc` (le zone in cui
// disegna) e `inCima(el, { pc: true, zona, area })`: la shell gli dà un
// contenitore per zona, dentro la scheda della sua area, nell'ordine delle
// zone. `inCima` risponde `true` se il modulo è in uso per la persona (anche
// quando non ha niente da mostrare): serve a dire «Niente tocca a te» invece di
// «Scegli un modulo». Il modulo legge dalle SUE funzioni, con i filtri e i
// permessi che il server applica già nel modulo: la Home non ha dati suoi e non
// mostra niente che la persona non vedrebbe aprendo il modulo (§11, punti 3 e 4).
// Un modulo con `inCima` e senza `zoneDaPc` disegna in 'tocca'.
// `pc: true` vuol dire «la Home riepilogo»: dalla 0.66.5 c'è solo da PC, e la
// shell non chiama mai `inCima` al telefono.
export const ZONE = ['tocca', 'girato', 'cantieri'];

// Master, «Home per aree»: «Al massimo tre righe per parte, poi “Altri N …›”».
export const MASSIME_RIGHE = 3;

// --- Le aree (dalla 0.65.0) -----------------------------------------------------------
// Ordine fisso (master: «Decisioni (in testa); SAL; Segnalazioni; Fatture;
// Giri; le altre quando arrivano»). Il colore viene dalle serie dei grafici
// (`c1`…`c5`, variabili --area-c1… in guscio.css): non è mai l'unico segnale,
// c'è sempre il nome. Magazzino (c5) entra quando il suo modulo disegna in
// Home: oggi non lo fa. Decisioni è grigia, `app-neutro`, senza colore nuovo,
// perché riguarda tutte le aree (Francesco, 10/12/2026 alle 19:2x: «Grigia
// "Decisioni"»).
export const AREE = [
  { id: 'decisioni', nome: 'Decisioni', colore: 'neutro', moduli: ['decisioni'] },
  { id: 'sal', nome: 'SAL', colore: 'c4', moduli: ['sal'] },
  { id: 'segnalazioni', nome: 'Segnalazioni', colore: 'c3', moduli: ['segnalazioni'] },
  // Dalla 0.71.0 anche il Giro fatture e «Da pagare».
  { id: 'fatture', nome: 'Fatture', colore: 'c2', moduli: ['stato-fatture', 'giro-fatture', 'da-pagare'] },
  { id: 'giri', nome: 'Giri', colore: 'c1', moduli: ['giri'] },
  { id: 'magazzino', nome: 'Magazzino', colore: 'c5', moduli: ['magazzino'] },
];
const areaDi = modulo => AREE.find(a => a.moduli.includes(modulo.id)) || null;

// Il riassunto accanto all'etichetta («4 SAL da fare · 2 righe da verificare»):
// una frase per parte, dal numero che la parte mostra nel titolo. La parte può
// dare la sua frase con `data-riassunto` (lo fa il riquadro «Giri»); se no si
// guarda il suo id; se l'id non è noto, il titolo stesso col numero.
const pl = (n, uno, piu) => (n === 1 ? uno : piu);
const FRASI_PARTI = {
  // «Sospeso» non compare più a schermo e «da verificare» è il nome di uno
  // stato: «SAL che toccano a te» ha anche quelli da approvare (0.65.0).
  'dec-home': n => `${n} ${pl(n, 'decisione', 'decisioni')} da prendere`,
  'sal-tocca': n => `${n} SAL da fare`,
  'sal-sospese-home': n => `${n} ${pl(n, 'riga', 'righe')} da verificare`,
  'sal-girati': n => `${n} ${pl(n, 'girato', 'girati')} da te`,
  'tocca-a-te': n => `${n} ${pl(n, 'tocca', 'toccano')} a te`,
  'segnalazioni-passate': n => `${n} ${pl(n, 'passata', 'passate')} da te`,
  'aperte-nei-cantieri': n => `${n} ${pl(n, 'aperta', 'aperte')} nei tuoi cantieri`,
  // «Da verificare» ovunque (Francesco, 10/12/2026); dalla 0.65.1 anche qui.
  'fatture-da-validare': n => `${n} da verificare`,
  'fatture-girate': n => `${n} ${pl(n, 'girata', 'girate')} da te`,
  'gf-home': n => `${n} nel giro da fare`,
  'dp-home': n => `${n} da pagare`,
};
function numeroDellaParte(parte) {
  if (parte.dataset.numero) return Number(parte.dataset.numero);
  const c = parte.querySelector('.rie-conta, .segn-conta-testo');
  const n = c ? parseInt(c.textContent, 10) : NaN;
  return Number.isFinite(n) ? n : null;
}
export function fraseDellaParte(parte) {
  if (parte.dataset.riassunto) return parte.dataset.riassunto;
  const n = numeroDellaParte(parte);
  if (n === null) return '';
  const f = FRASI_PARTI[parte.id];
  if (f) return f(n);
  const h = parte.querySelector('h2');
  return h ? h.textContent.trim() : '';
}

// Giorni interi fra una data (ISO, o 14 cifre AAAAMMGGHHMMSS) e oggi, contati
// sul calendario del PC; null se la data non si legge.
export function giorniDa(data, ora = new Date()) {
  const t = String(data || '');
  let giorno = null;
  if (/^\d{8}/.test(t)) giorno = new Date(Number(t.slice(0, 4)), Number(t.slice(4, 6)) - 1, Number(t.slice(6, 8)));
  else if (t) {
    const d = new Date(t);
    if (!Number.isNaN(d.getTime())) giorno = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  if (!giorno) return null;
  const oggi = new Date(ora.getFullYear(), ora.getMonth(), ora.getDate());
  return Math.max(0, Math.round((oggi - giorno) / 86400000));
}

export function fraseGiorni(n) {
  if (n === null || n === undefined) return '';
  if (n === 0) return 'da oggi';
  if (n === 1) return 'da ieri';
  return `da ${n} giorni`;
}

// Le soglie dell'attesa, le stesse di «Tocca a te» delle Segnalazioni: fino a 2
// giorni normale, da 3 a 6 da guardare, da 7 in su ferma da più di una settimana.
export function livelloAttesa(giorni) {
  if (giorni === null || giorni === undefined) return 'normale';
  if (giorni >= 7) return 'ferma';
  if (giorni >= 3) return 'attenzione';
  return 'normale';
}

// «Altri 2 SAL», «Altre 3 fatture»: il genere da «Vedi tutti» / «Vedi tutte»,
// il nome da `altri` o dalla prima parola del titolo («SAL che toccano a te»
// → SAL, «Decisioni da prendere» → decisioni). Con uno solo e un nome che non
// cambia al singolare (una sigla: «SAL»), «Un altro SAL» (0.65.0, Designer).
export function fraseAltri(n, { titolo = '', tutteTesto = 'Vedi tutte', altri = '' } = {}) {
  const maschile = /tutti\b/i.test(tutteTesto);
  const prima = String(titolo).trim().split(/\s+/)[0] || '';
  const nome = altri || (prima && prima === prima.toUpperCase() ? prima : prima.toLowerCase());
  if (n === 1 && nome && nome === nome.toUpperCase()) return `${maschile ? 'Un altro' : 'Un\'altra'} ${nome}`;
  return `${maschile ? 'Altri' : 'Altre'} ${n}${nome ? ` ${nome}` : ''}`;
}

// Un riquadro (una parte di un'area). `righe`: [{ href | chiave, titolo, sotto,
// giorni }] già ordinate; se sono più di MASSIME_RIGHE se ne mostrano le prime
// e la riga «Altri N …›» porta a `tutte` (il modulo già filtrato). Una riga con
// `chiave` e senza `href` è un pulsante: il modulo ci collega l'apertura
// (data-chiave). Senza righe: niente.
// Dalla 0.64.0: il numero nel titolo dopo il «·»; `sempreTutte` mette «Vedi
// tutte» anche con poche righe; una riga può avere `sopra`, `attesa` e
// `livello` al posto dei giorni, `riservata`.
const LUCCHETTO_HOME = '<svg class="rie-lucchetto" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
export function riquadroRiepilogo({
  id, titolo, righe, tutte = '', tutteTesto = 'Vedi tutte', sempreTutte = false, altri = '',
}) {
  if (!righe || righe.length === 0) return '';
  const visibili = righe.slice(0, MASSIME_RIGHE);
  const resto = righe.length - visibili.length;
  const riga = r => {
    const livello = r.livello || livelloAttesa(r.giorni);
    const attesa = r.attesa || fraseGiorni(r.giorni);
    const sotto = r.riservata || r.sotto
      ? `<span class="rie-sotto tenue">${r.riservata ? `<span class="rie-riservata">${LUCCHETTO_HOME}Riservata</span>` : ''}${scappaHtml(r.sotto || '')}</span>` : '';
    const dentro = `
        <span class="rie-corpo">
          ${r.sopra ? `<span class="rie-sopra tenue">${scappaHtml(r.sopra)}</span>` : ''}
          <span class="rie-titolo">${scappaHtml(r.titolo || '—')}</span>
          ${sotto}
        </span>
        ${attesa ? `<span class="rie-attesa">${scappaHtml(attesa)}</span>` : ''}
        <span class="rie-freccia" aria-hidden="true">›</span>`;
    return r.href
      ? `<li><a class="rie-riga rie-${livello}" href="${scappaHtml(r.href)}" data-attesa="${livello}">${dentro}</a></li>`
      : `<li><button type="button" class="rie-riga rie-${livello}" data-attesa="${livello}" data-chiave="${scappaHtml(r.chiave || '')}">${dentro}</button></li>`;
  };
  let piede = '';
  if (tutte && resto > 0) {
    piede = `<a class="rie-tutte rie-altri" href="${scappaHtml(tutte)}"><span>${scappaHtml(fraseAltri(resto, { titolo, tutteTesto, altri }))}</span><span class="rie-freccia" aria-hidden="true">›</span></a>`;
  } else if (tutte && sempreTutte) {
    piede = `<a class="rie-tutte" href="${scappaHtml(tutte)}">${scappaHtml(tutteTesto)}</a>`;
  }
  return `
    <section class="rie-riquadro" id="${scappaHtml(id)}">
      <div class="rie-testa"><h2>${scappaHtml(titolo)} <span class="rie-punto">·</span> <span class="rie-conta">${righe.length}</span></h2></div>
      <ul class="rie-elenco">${visibili.map(riga).join('')}</ul>
      ${piede}
    </section>`;
}

// «Niente tocca a te»: piccolo, con la spunta disegnata e la parola (il colore
// non è l'unico segno). Lo mette la shell quando nessuna area ha niente.
function riquadroNienteToccaATe() {
  return `
    <section class="segn-tocca segn-niente rie-niente" id="tocca-a-te-vuoto">
      <svg class="segn-niente-spunta" width="32" height="32" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" stroke-width="3"/><path d="M12 21l6 6 11-13" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <h2>Niente tocca a te</h2>
    </section>`;
}

// Dalla 0.50.0 un modulo può dichiarare `visibile()`: se risponde falso, la
// tessera non c'è. Un modulo che sbaglia nella risposta resta nascosto, non
// toglie la home agli altri.
const sicuro = modulo => {
  if (typeof modulo.visibile !== 'function') return true;
  try {
    return Boolean(modulo.visibile());
  } catch {
    return false;
  }
};

const zoneDi = modulo => (Array.isArray(modulo.zoneDaPc) ? modulo.zoneDaPc.filter(z => ZONE.includes(z)) : ['tocca']);
const contenitore = (m, zona) => `<div class="in-cima" data-modulo="${scappaHtml(m.id)}" data-zona="${zona}" data-pc="1"></div>`;

// Le schede delle aree. I moduli che non stanno in nessuna area restano in
// cima, coi loro riquadri di sempre (dalla 0.65.0 le Decisioni sono l'area
// grigia in testa: oggi non ce n'è nessuno).
function htmlAree(inCima) {
  const fuori = inCima.filter(m => !areaDi(m));
  const inTesta = fuori.map(m => zoneDi(m).map(z => contenitore(m, z)).join('')).join('');
  const schede = AREE.map(a => {
    const moduli = inCima.filter(m => a.moduli.includes(m.id));
    if (moduli.length === 0) return '';
    const parti = ZONE.flatMap(z => moduli.filter(m => zoneDi(m).includes(z)).map(m => contenitore(m, z))).join('');
    return `
      <section class="area-scheda area-${a.colore}" data-area="${a.id}" aria-labelledby="area-${a.id}-nome" hidden>
        <div class="area-testa">
          <span class="area-etichetta" id="area-${a.id}-nome">${scappaHtml(a.nome)}</span>
          <span class="area-riassunto"></span>
        </div>
        ${parti}
      </section>`;
  }).join('');
  return { inTesta, schede };
}

// Solo da PC. Il contenitore porta anche `home-pc`, il nome di sempre (lo
// cercano i collaudi che aprono la Home da PC prima di andare altrove).
function vistaHomeAree(el, inCima) {
  const { inTesta, schede } = htmlAree(inCima);
  el.innerHTML = `
    <div class="home-aree home-pc">
      <div class="home-fuori-area">${inTesta}</div>
      ${schede}
      <div class="home-niente" id="home-niente"></div>
      <p class="tenue home-pc-vuota" id="home-pc-vuota">Scegli un modulo dalla barra a sinistra.</p>
    </div>`;
  const casa = el.querySelector('.home-aree');
  const riquadri = [...el.querySelectorAll('.home-aree .in-cima')];
  const pieno = r => r.innerHTML.trim() !== '';
  const niente = el.querySelector('#home-niente');
  // «Niente tocca a te» e «Scegli un modulo» compaiono solo quando TUTTI i
  // moduli hanno risposto: mentre leggono non si mostra una frase che fra un
  // attimo sarebbe falsa (revisore, 0.54.0).
  let risposto = false;
  let inUso = false;
  const guarda = () => {
    for (const scheda of el.querySelectorAll('.area-scheda')) {
      const parti = [...scheda.querySelectorAll('.in-cima')].filter(pieno);
      scheda.hidden = parti.length === 0;
      const frasi = parti.flatMap(p => [...p.children].filter(x => x.tagName === 'SECTION')).map(fraseDellaParte).filter(Boolean);
      const testo = frasi.join(' · ');
      const dove = scheda.querySelector('.area-riassunto');
      if (dove.textContent !== testo) dove.textContent = testo;
    }
    const qualcosa = riquadri.some(pieno);
    const serveNiente = risposto && !qualcosa && inUso;
    if (serveNiente && !niente.innerHTML) niente.innerHTML = riquadroNienteToccaATe();
    if (!serveNiente && niente.innerHTML) niente.innerHTML = '';
    casa.classList.toggle('senza-niente', risposto && !qualcosa && !serveNiente);
    // Con una scheda sola (o nessuna) la Home resta una colonna al centro, come prima delle due
    // colonne da PC (Designer, 19/12/2026, «Due colonne di riquadri da PC»).
    casa.classList.toggle('una-sola', el.querySelectorAll('.area-scheda:not([hidden])').length <= 1);
  };
  const chiamate = [];
  for (const riquadro of riquadri) {
    const modulo = inCima.find(m => m.id === riquadro.dataset.modulo);
    const area = areaDi(modulo);
    new MutationObserver(guarda).observe(riquadro, { childList: true, subtree: true });
    chiamate.push(Promise.resolve()
      .then(() => modulo.inCima(riquadro, { pc: true, zona: riquadro.dataset.zona, area: area ? area.id : '' }))
      .then(r => { if (r === true) inUso = true; })
      .catch(() => { riquadro.innerHTML = ''; }));
  }
  guarda();
  Promise.allSettled(chiamate).then(() => { risposto = true; guarda(); });
}

export function vistaHome(el, tuttiIModuli) {
  const moduli = tuttiIModuli.filter(sicuro);
  // Da PC (dalla 0.54.0, Francesco, 06/12/2026: «perchè ho due volte i moduli,
  // non ha senso»): niente tessere, i moduli stanno nella barra laterale.
  if (daPc()) {
    // Lo stato dei giri non è un modulo (core/giri.js), ma alla Home si
    // presenta come un modulo che disegna nell'area «Giri», per chi amministra.
    const inCima = [...moduli.filter(m => typeof m.inCima === 'function'), riquadroGiriHome];
    el.classList.add('vista-larga', 'vista-scorre', 'vista-home');
    vistaHomeAree(el, inCima);
    return;
  }
  // Al telefono (dalla 0.66.5, Francesco, 15/12/2026): solo le tessere dei
  // moduli, come prima della 0.65.0 ma senza «Tocca a te» in cima.
  // Dalla 0.73.0 (Francesco, 19/12/2026): ogni tessera porta il pallino col numero che il
  // modulo ha nella barra del PC, a destra prima della freccia; senza niente da fare, niente
  // pallino. I numeri sono quelli che la barra ha già letto: la Home non chiede altro al server.
  el.classList.remove('vista-home');
  const pallino = n => (n > 0 ? `<span class="tessera-numero" aria-label="${n} che toccano a te">${n}</span>` : '');
  const tessere = moduli.map(modulo => `
    <a class="tessera" href="#/${modulo.id}" data-modulo="${scappaHtml(modulo.id)}">
      <span class="icona" aria-hidden="true">${modulo.icona}</span>
      <span>
        <span class="nome">${scappaHtml(modulo.titolo)}</span>
      </span>
      ${pallino(numeroLetto(modulo.id))}
    </a>
  `).join('');
  el.innerHTML = `
    <h2 class="home-telefono-titolo">Moduli</h2>
    <nav class="griglia-moduli">${tessere}</nav>`;
  const aggiorna = () => {
    if (!el.isConnected || !el.querySelector('.griglia-moduli')) { window.removeEventListener(EVENTO_NUMERI, aggiorna); return; }
    for (const t of el.querySelectorAll('.tessera[data-modulo]')) {
      const n = numeroLetto(t.dataset.modulo);
      const vecchio = t.querySelector('.tessera-numero');
      if (vecchio) vecchio.remove();
      if (n > 0) t.insertAdjacentHTML('beforeend', pallino(n));
    }
  };
  window.addEventListener(EVENTO_NUMERI, aggiorna);
}
