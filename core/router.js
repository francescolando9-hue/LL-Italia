// Router hash della shell: le rotte si registrano per prefisso (es. "#/bolle").
import { liberaPostoNellaBarra } from './barra-moduli.js';
let rotte = [];
let outlet = null;

export function registraRotta(prefisso, render) {
  rotte.push({ prefisso, render });
  // Il prefisso più lungo vince: "#/bolle/impostazioni" prima di "#/bolle".
  rotte.sort((a, b) => b.prefisso.length - a.prefisso.length);
}

export function avviaRouter(elemento, { genitoreDi = () => '' } = {}) {
  outlet = elemento;
  window.addEventListener('hashchange', gestisci);
  preparaStoria(genitoreDi);
  gestisci();
}

// --- La storia dell'app (0.63.1, usabilità) ----------------------------------
// Ogni voce della storia scritta dall'app porta `n`, quante pagine dell'app ci
// sono sotto. «Indietro» (core/indietro.js) torna con history.back() solo se
// n > 0: altrimenti uscirebbe dall'app, e va invece alla pagina sopra.
let profondita = 0;
export function profonditaStoria() {
  return profondita;
}
const statoCon = n => ({ ...(history.state && typeof history.state === 'object' ? history.state : {}), n });

// Aperta l'app direttamente su una pagina interna (un collegamento, una
// notifica, una ricarica), sotto non c'è niente: il tasto indietro del telefono
// uscirebbe. Si mettono sotto la Home e la pagina sopra, senza disegnarle.
function preparaStoria(genitoreDi) {
  if (history.state && Number.isInteger(history.state.n)) {
    profondita = history.state.n;
    return;
  }
  const attuale = location.hash || '#/';
  const sopra = genitoreDi(attuale);
  if (!sopra) {
    history.replaceState(statoCon(0), '', attuale);
    return;
  }
  history.replaceState({ n: 0 }, '', '#/home');
  let n = 0;
  if (sopra !== '#/home') {
    n += 1;
    history.pushState({ n }, '', sopra);
  }
  n += 1;
  history.pushState({ n }, '', attuale);
  profondita = n;
}

// Naviga via hash; con sostituisci=true non lascia traccia nella history.
export function naviga(hash, sostituisci = false) {
  if (sostituisci) {
    history.replaceState(statoCon(profondita), '', hash);
    gestisci();
  } else {
    location.hash = hash;
  }
}

// Una guardia sola, della shell (dalla 0.57.0): riceve il percorso e risponde
// con l'hash dove andare invece, o ''. Con «Solo dispositivi registrati» acceso
// un dispositivo non registrato vede solo la registrazione.
let guardia = () => '';
export function impostaGuardia(funzione) {
  guardia = funzione;
}

function gestisci() {
  // Una voce nuova (un collegamento, location.hash) non ha ancora `n`: è una
  // pagina in più sopra quella di prima. Tornando indietro o avanti `n` c'è già.
  if (history.state && Number.isInteger(history.state.n)) {
    profondita = history.state.n;
  } else {
    profondita += 1;
    // Senza indirizzo: si scrive solo lo stato della voce, l'indirizzo resta.
    history.replaceState(statoCon(profondita), '');
  }
  const grezzo = location.hash || '#/';
  // I parametri vanno dentro l'hash, non nella query della pagina: così non
  // vengono inviati al server né finiscono nei suoi log.
  const taglio = grezzo.indexOf('?');
  const percorso = taglio === -1 ? grezzo : grezzo.slice(0, taglio);
  const altrove = guardia(percorso);
  if (altrove && altrove !== percorso) {
    naviga(altrove, true);
    return;
  }
  const parametri = new URLSearchParams(taglio === -1 ? '' : grezzo.slice(taglio + 1));
  const rotta = rotte.find(r => percorso === r.prefisso || percorso.startsWith(r.prefisso + '/'));
  if (!rotta) {
    naviga('#/', true);
    return;
  }
  outlet.innerHTML = '';
  // Una vista larga (Home e Segnalazioni da PC) si segna da sola; ogni cambio di
  // pagina riparte dalla colonna normale (0.53.0).
  outlet.className = 'vista';
  // Il titolo di pagina lo dichiara di nuovo la rotta che si apre (0.62.0, C1).
  delete outlet.dataset.titolo;
  // Il posto del modulo nella barra si svuota: lo riempie la pagina che si apre.
  liberaPostoNellaBarra();
  const sottoPercorso = percorso.slice(rotta.prefisso.length).replace(/^\//, '');
  rotta.render(outlet, sottoPercorso, parametri);
  window.scrollTo(0, 0);
}

// Rilegge la rotta in corso: serve quando la finestra attraversa i 1024 px e la
// vista va ridisegnata nell'altra forma (0.53.0).
export function ridisegnaRotta() {
  if (outlet) gestisci();
}

// Rimuove i parametri dall'indirizzo senza ricaricare la vista: si usa dopo
// aver consumato un link di configurazione, per non lasciarne traccia.
export function pulisciParametri() {
  const grezzo = location.hash || '';
  const taglio = grezzo.indexOf('?');
  if (taglio === -1) return;
  history.replaceState(history.state, '', grezzo.slice(0, taglio));
}

// --- «Indietro» uguale in tutta l'app (0.63.1, usabilità; consegna 0.63.1, aggiunta
// delle 23:45; testi e scelte del Designer, ritorno del 09/12/2026 alle 23:55).
//
// Su ogni pagina che non è la prima di un modulo c'è un «Indietro» in alto a
// sinistra, sopra il titolo. Lo disegna la shell: i moduli non fanno niente, e
// una vista nuova con indirizzo `#/<modulo>/…` lo ha da sola.
//
// Cosa fa il tocco: torna alla pagina di prima, come il tasto indietro del
// telefono e del browser. Se la pagina è stata aperta da un collegamento o da
// una ricarica e prima non c'è niente dell'app, va alla pagina «sopra»
// (`genitoreDi`) senza lasciare traccia nella storia. All'apertura su una
// pagina interna il router mette sotto la Home e la pagina sopra
// (`preparaStoria`, sopra), così il tasto del telefono non esce
// dall'app.

// Le pagine senza «Indietro»: la Home, la prima pagina di ogni modulo e quelle
// in cui si arriva da un invito, da un link di configurazione o dalla guardia
// della registrazione, dove «la pagina di prima» non c'è.
// «Girate» dello Stato fatture è una parte del modulo accanto a «Cerca le
// fatture» (segmenti), non una pagina sotto: niente Indietro, come la prima.
const SENZA_INDIETRO = new Set(['', '#', '#/', '#/home', '#/benvenuto', '#/invito', '#/configura-tutto', '#/collega', '#/registrazione', '#/stato-fatture/da-validare',
  // Le schede in cima al SAL (Conteggi · Righe sospese · SAL emessi, 0.63.1):
  // si passa dall'una all'altra con la barra, come le parti dello Stato fatture.
  // Dalla 0.65.1 (seconda parte) «Da fare» e «Storico»: anche lo Storico.
  '#/sal/sospese', '#/sal/emessi', '#/sal/conteggi', '#/sal/storico',
  // «Da vedere» e «Viste», i segmenti in testa alla Riunione.
  '#/riunione/viste']);
// Le pagine della shell fuori dai moduli e la loro pagina sopra.
const SOPRA = {
  '#/impostazioni': '#/home',
  '#/informazioni': '#/impostazioni',
  '#/gestione': '#/impostazioni',
  '#/condividi-tutto': '#/impostazioni',
  // Le schede di una riga sospesa e di un SAL emesso tornano al loro elenco.
  '#/sal/sospesa': '#/sal/sospese',
  '#/sal/emesso': '#/sal/emessi',
};

export function genitoreDi(hash) {
  const [percorso, filtri = ''] = String(hash || '').split('?');
  // Lo Stato fatture filtrato sul numero di un fornitore: ci si arriva dalla sua pagina.
  const fornitore = percorso === '#/stato-fatture' && new URLSearchParams(filtri).get('idFornitore');
  if (/^[1-9]\d{0,8}$/.test(fornitore || '')) return `#/fornitore/${fornitore}`;
  if (SENZA_INDIETRO.has(percorso)) return '';
  if (SOPRA[percorso]) return SOPRA[percorso];
  const parti = percorso.replace(/^#\//, '').split('/').filter(Boolean);
  // Le pagine di un fornitore e di un cantiere non stanno sotto un modulo.
  if (['fornitore', 'commessa'].includes(parti[0])) return '#/home';
  // `#/<modulo>` è la prima pagina del modulo; `#/<modulo>/…` sta sotto di lei.
  if (parti.length < 2) return '';
  // Le pagine di configurazione di un modulo arrivano da un link: niente Indietro.
  if (parti[1] === 'configura') return '';
  // Il Magazzino di un cantiere (`#/magazzino/<cantiere>/<parte>`) è la sua
  // pagina principale: ha la scelta del cantiere e le parti a segmenti, e un
  // «Indietro» farebbe da doppione a «Home» (Designer, 10/12/2026 00:5x).
  // Non «Tutti i cantieri»: ci si arriva dalla pagina di un fornitore.
  if (parti[0] === 'magazzino' && parti.length === 3 && parti[1] !== 'tutti') return '';
  return `#/${parti[0]}`;
}

const FRECCIA = '<svg class="icona-indietro" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function tornaIndietro(genitore) {
  if (profonditaStoria() > 0) {
    history.back();
    return;
  }
  naviga(genitore || '#/home', true);
}

// Mette il pulsante in cima alla vista, se la pagina ne ha uno e non c'è già.
export function mettiIndietro(el) {
  if (!el) return;
  const genitore = genitoreDi(location.hash);
  const esistente = el.querySelector(':scope > .barra-indietro');
  if (!genitore) {
    if (esistente) esistente.remove();
    return;
  }
  if (esistente) {
    if (el.firstElementChild !== esistente) el.prepend(esistente);
    return;
  }
  const barra = document.createElement('div');
  barra.className = 'barra-indietro';
  barra.innerHTML = `<a class="btn btn-secondario btn-indietro" id="indietro" href="${genitore}">${FRECCIA}<span>Indietro</span></a>`;
  barra.querySelector('a').addEventListener('click', evento => {
    evento.preventDefault();
    tornaIndietro(genitore);
  });
  el.prepend(barra);
}
