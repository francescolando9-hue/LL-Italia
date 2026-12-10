// Home/launcher della shell: una tessera per modulo.
//
// Dalla 0.43.0 un modulo può dichiarare `inCima(el)`: la home gli dà un
// riquadro sopra le tessere, e il modulo ci disegna quello che chi apre l'app
// deve vedere subito — oggi «Tocca a te» delle Segnalazioni. Il modulo decide
// se disegnare qualcosa: senza niente da dire il riquadro resta vuoto e la
// home è quella di prima. La shell non sa cosa ci finisce dentro.
//
// Dalla 0.63.0 (consegna §11) la Home da PC è il RIEPILOGO della persona, in
// tre zone (vedi sotto, «Il riepilogo da PC»). Il telefono non cambia.
import { scappaHtml } from './impostazioni.js';
import { daPc } from './schermo.js';
import { riquadroGiriHome } from './giri.js';

// --- Il riepilogo da PC (dalla 0.63.0) -------------------------------------------
// Francesco, 09/12/2026: «visto che da PC abbiamo un sacco di spazio nella home,
// ci starebbe che oltre alle segnalazioni aperte, mi elencasse anche le fatture
// … un riepilogo della mia situazione»; «le fatture che mi hanno girato, le
// segnalazioni che mi hanno girato, le fatture che ho girato io a qualcuno, le
// segnalazioni che ho girato io a qualcuno».
//
// Le ZONE, nell'ordine:
//   - 'tocca'    ciò che aspetta un'azione della persona;
//   - 'girato'   ciò che ha passato o girato ad altri, ancora aperto;
//   - 'cantieri' «Aperte nei tuoi cantieri».
// Un modulo che ha qualcosa da dire in Home da PC dichiara `zoneDaPc` (le zone
// in cui disegna) e `inCima(el, { pc: true, zona })`: la shell gli dà un
// riquadro per zona e non sa cosa ci finisce dentro, come prima. `inCima`
// risponde `true` se il modulo è in uso per la persona (anche quando non ha
// niente da mostrare): serve a dire «Niente tocca a te» invece di «Scegli un
// modulo». Il modulo legge dalle SUE funzioni, con i filtri e i permessi che il
// server applica già nel modulo: la Home non ha dati suoi e non mostra niente
// che la persona non vedrebbe aprendo il modulo (§11, punti 3 e 4).
// Un modulo con `inCima` e senza `zoneDaPc` disegna in 'tocca', come prima.
//
// Sotto, i pezzi comuni ai riquadri: il riquadro con titolo, numero, al massimo
// MASSIME_RIGHE righe e «Vedi tutte»; la frase dei giorni. Il SAL, quando
// arriva, dichiara le sue zone e usa gli stessi pezzi.
export const ZONE = ['tocca', 'girato', 'cantieri'];

// §11, punto 2: «al massimo 5-8 righe, ordinate per la più vecchia o la più
// urgente, e un “vedi tutte” che apre il modulo già filtrato».
export const MASSIME_RIGHE = 8;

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

// Un riquadro del riepilogo. `righe`: [{ href | chiave, titolo, sotto, giorni }]
// già ordinate; se sono più di MASSIME_RIGHE se ne mostrano le prime e
// «Vedi tutte (N)» porta a `tutte` (l'indirizzo del modulo già filtrato).
// Una riga con `chiave` e senza `href` è un pulsante: il modulo ci collega
// l'apertura (data-chiave), come fa nelle sue pagine. Senza righe: niente.
// «Vedi tutte» senza numero, che c'è già nel titolo; per i conteggi del SAL
// «Vedi tutti» (`tutteTesto`). Testi del Designer, 09/12/2026 20:46.
// Dalla 0.64.0 (Home da PC allargata, Designer 10/12/2026 10:35):
//   - il numero sta nel titolo dopo il «·» («Decisioni da prendere · 5»): il
//     tondo resta solo nella barra dei moduli;
//   - `sempreTutte`: «Vedi tutte» anche con poche righe (il modulo ha altro);
//   - una riga può avere `sopra` (la riga piccola sopra il titolo), `attesa`
//     e `livello` al posto dei giorni (la scadenza delle Decisioni),
//     `riservata` (il lucchetto e la parola) prima del `sotto`.
const LUCCHETTO_HOME = '<svg class="rie-lucchetto" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
export function riquadroRiepilogo({ id, titolo, righe, tutte = '', tutteTesto = 'Vedi tutte', sempreTutte = false }) {
  if (!righe || righe.length === 0) return '';
  const visibili = righe.slice(0, MASSIME_RIGHE);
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
  return `
    <section class="rie-riquadro" id="${scappaHtml(id)}">
      <div class="rie-testa"><h2>${scappaHtml(titolo)} · <span class="rie-conta">${righe.length}</span></h2></div>
      <ul class="rie-elenco">${visibili.map(riga).join('')}</ul>
      ${(sempreTutte || righe.length > visibili.length) && tutte ? `<a class="rie-tutte" href="${scappaHtml(tutte)}">${scappaHtml(tutteTesto)}</a>` : ''}
    </section>`;
}

// «Niente tocca a te» (dalla 0.54.0 lo disegnava il modulo Segnalazioni; dalla
// 0.63.0 la zona «Tocca a te» raccoglie più moduli, e il riquadro lo mette la
// shell quando nessuno ha niente in quella zona). Piccolo, alto quanto il suo
// contenuto, con la spunta disegnata e la parola: il colore non è l'unico segno.
function riquadroNienteToccaATe() {
  return `
    <section class="segn-tocca segn-niente rie-niente" id="tocca-a-te-vuoto">
      <svg class="segn-niente-spunta" width="32" height="32" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" stroke-width="3"/><path d="M12 21l6 6 11-13" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <h2>Niente tocca a te</h2>
    </section>`;
}

// Dalla 0.50.0 un modulo può dichiarare `visibile()`: se risponde falso, la
// tessera non c'è (lo Stato fatture, che vede solo chi è abilitato). Anche qui
// la shell chiede al descrittore e non sa perché; un modulo che sbaglia nella
// risposta resta nascosto, non toglie la home agli altri.
const sicuro = modulo => {
  if (typeof modulo.visibile !== 'function') return true;
  try {
    return Boolean(modulo.visibile());
  } catch {
    return false;
  }
};

// L'ordine dei riquadri in «Tocca a te» (Designer, 10/12/2026 10:35, schizzo
// della Home allargata): Decisioni, SAL, Segnalazioni, Fatture; poi gli altri
// nell'ordine della barra. Nelle altre zone resta l'ordine della barra.
export const ORDINE_TOCCA = ['decisioni', 'sal', 'segnalazioni', 'stato-fatture'];
const postoInTocca = m => (ORDINE_TOCCA.includes(m.id) ? ORDINE_TOCCA.indexOf(m.id) : ORDINE_TOCCA.length);
const zoneDi = modulo => (Array.isArray(modulo.zoneDaPc) ? modulo.zoneDaPc.filter(z => ZONE.includes(z)) : ['tocca']);

function vistaHomePc(el, inCima) {
  el.classList.add('vista-larga', 'vista-scorre');
  // Due colonne quando c'è posto (guscio.css): a sinistra «Tocca a te», a
  // destra «Hai girato tu» e «Aperte nei tuoi cantieri». Con la finestra
  // stretta le colonne si impilano nello stesso ordine.
  const contenitori = zona => inCima.filter(m => zoneDi(m).includes(zona))
    .map((m, i) => ({ m, i })).sort((a, b) => (zona === 'tocca' ? postoInTocca(a.m) - postoInTocca(b.m) : 0) || a.i - b.i).map(x => x.m)
    .map(m => `<div class="in-cima" data-modulo="${scappaHtml(m.id)}" data-zona="${zona}" data-pc="1"></div>`).join('');
  el.innerHTML = `
    <div class="home-pc">
      <div class="home-colonna home-colonna-tocca" data-zona="tocca">
        ${contenitori('tocca')}
        <div class="home-niente" id="home-niente"></div>
      </div>
      <div class="home-colonna home-colonna-altro">
        <div class="home-zona" data-zona="girato">${contenitori('girato')}</div>
        <div class="home-zona" data-zona="cantieri">${contenitori('cantieri')}</div>
      </div>
      <p class="tenue home-pc-vuota" id="home-pc-vuota">Scegli un modulo dalla barra a sinistra.</p>
    </div>`;
  const contenitore = el.querySelector('.home-pc');
  const riquadri = [...el.querySelectorAll('.in-cima')];
  const pieno = r => r.innerHTML.trim() !== '';
  const niente = el.querySelector('#home-niente');
  // La riga «Scegli un modulo» e «Niente tocca a te» compaiono solo quando
  // TUTTI i moduli hanno risposto: mentre leggono non si mostra una frase che
  // fra un attimo sarebbe falsa (revisore, 0.54.0). Se poi un modulo disegna o
  // svuota il suo riquadro, le frasi seguono.
  let risposto = false;
  let inUso = false;
  const guarda = () => {
    const tocca = riquadri.filter(r => r.dataset.zona === 'tocca');
    const altri = riquadri.filter(r => r.dataset.zona !== 'tocca');
    const nienteInTocca = risposto && !tocca.some(pieno);
    // «Niente tocca a te» se almeno un modulo è in uso per la persona (o ha
    // disegnato altrove); se nessuno lo è, la riga che rimanda alla barra.
    const serveNiente = nienteInTocca && (inUso || altri.some(pieno));
    if (serveNiente && !niente.innerHTML) niente.innerHTML = riquadroNienteToccaATe();
    if (!serveNiente && niente.innerHTML) niente.innerHTML = '';
    contenitore.classList.toggle('senza-niente', risposto && !riquadri.some(pieno) && !serveNiente);
    // Una colonna sola se l'altra è vuota: lo spazio non resta bianco a metà.
    const destra = altri.some(pieno);
    const sinistra = tocca.some(pieno) || serveNiente;
    contenitore.classList.toggle('home-due-colonne', destra && sinistra);
    contenitore.classList.toggle('home-solo-destra', destra && !sinistra);
  };
  const chiamate = [];
  for (const riquadro of riquadri) {
    const modulo = inCima.find(m => m.id === riquadro.dataset.modulo);
    new MutationObserver(guarda).observe(riquadro, { childList: true, subtree: true });
    chiamate.push(Promise.resolve()
      .then(() => modulo.inCima(riquadro, { pc: true, zona: riquadro.dataset.zona }))
      .then(r => { if (r === true) inUso = true; })
      .catch(() => { riquadro.innerHTML = ''; }));
  }
  Promise.allSettled(chiamate).then(() => { risposto = true; guarda(); });
}

export function vistaHome(el, tuttiIModuli) {
  const moduli = tuttiIModuli.filter(sicuro);
  const inCima = moduli.filter(m => typeof m.inCima === 'function');
  // Da PC (dalla 0.54.0, decisione di Francesco del 06/12/2026: «perchè ho due
  // volte i moduli, non ha senso»): niente tessere e niente titolo «Moduli», che
  // stanno già nella barra laterale. Dalla 0.63.0 il riepilogo (sopra). Se
  // nessun modulo ha niente da dire, una riga rimanda alla barra: la pagina non
  // resta bianca.
  if (daPc()) {
    // Dalla 0.64.0 anche lo stato dei giri, per chi amministra (core/giri.js):
    // non è un modulo, ma alla Home si presenta come un modulo che disegna a destra.
    vistaHomePc(el, [...inCima, riquadroGiriHome]);
    return;
  }
  const tessere = moduli.map(modulo => `
    <a class="tessera" href="#/${modulo.id}">
      <span class="icona" aria-hidden="true">${modulo.icona}</span>
      <span>
        <span class="nome">${scappaHtml(modulo.titolo)}</span>
      </span>
    </a>
  `).join('');
  // Al telefono (§11, punto 6: «Nella versione mobile invece rimane solo
  // l'elenco moduli») solo i moduli che disegnano in 'tocca', come prima.
  const sulTelefono = inCima.filter(m => zoneDi(m).includes('tocca'));
  el.innerHTML = `
    ${sulTelefono.map(m => `<div class="in-cima" data-modulo="${scappaHtml(m.id)}"></div>`).join('')}
    <h2 class="tenue" style="margin:4px 4px 12px">Moduli</h2>
    <nav class="griglia-moduli">${tessere}</nav>
  `;
  for (const modulo of sulTelefono) {
    const riquadro = el.querySelector(`.in-cima[data-modulo="${modulo.id}"]`);
    // Un modulo che sbaglia qui non deve togliere la home a nessuno.
    Promise.resolve().then(() => modulo.inCima(riquadro)).catch(() => { riquadro.innerHTML = ''; });
  }
}
