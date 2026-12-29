// Barra laterale dei moduli (dalla 0.53.0), solo da PC (1024 px e più).
//
// Voci alte 56 px, nell'ordine: Home, Segnalazioni (col numero di «Tocca a
// te»), Stato fatture (solo se il dispositivo è abilitato), un filo, Bolle,
// Foto cantiere. In Segnalazioni, sotto un filo, «Aperte per cantiere». In
// fondo il nome di chi usa l'app.
//
// La shell non sa com'è fatto un modulo: ciò che serve alla barra lo chiede al
// descrittore. Un modulo può dichiarare `perBarra()` (anche asincrona) che
// risponde `{ numero, sotto: [{ href, titolo, nota }] }`: il numero va sulla
// sua voce, `sotto` compare quando il modulo è quello aperto. Un modulo che
// sbaglia nella risposta resta senza numero: non toglie la barra agli altri.
import { scappaHtml, impostazioniApp } from './impostazioni.js';
import { soloRegistratiAcceso, registrato } from './accesso.js';
import { creaManiglia } from './larghezze.js';

// L'ordine della barra: i moduli che contano per primi, poi il filo, poi quelli
// che si usano in cantiere. Un modulo non elencato va dopo il filo.
// Dalla 0.62.0 (P4, Francesco 08/12/2026) il Magazzino sta nel primo gruppo,
// dopo Stato fatture: si guarda e si decide, non si manda dal cantiere.
// Dalla 0.63.0 il SAL, dopo il Magazzino: si guarda e si valida dal PC.
// Dalla 0.64.0 le Decisioni per prime: si risponde e si va avanti.
// Dalla 0.71.0 il Giro fatture e «Da pagare», in fondo al primo gruppo.
const PRIMA_DEL_FILO = ['decisioni', 'segnalazioni', 'stato-fatture', 'magazzino', 'sal', 'giro-fatture', 'da-pagare'];

// Dalla 0.58.0 (seguito della 0.57.0): con «Solo dispositivi registrati» acceso,
// un dispositivo non registrato non vede le voci dei moduli, come in home: la
// guardia della shell lo porterebbe comunque alla registrazione.
const visibile = modulo => {
  if (soloRegistratiAcceso() && !registrato()) return false;
  if (typeof modulo.visibile !== 'function') return true;
  try { return Boolean(modulo.visibile()); } catch { return false; }
};

const aperto = (hash, id) => hash === `#/${id}` || hash.startsWith(`#/${id}/`) || hash.startsWith(`#/${id}?`);

let ultimoDisegno = 0;

// I numeri già letti dalla barra (dalla 0.73.0): li legge anche la Home al telefono per i pallini
// delle tessere (Francesco, 19/12/2026: «pallini col numero sulle tessere»). La Home NON chiede
// niente al server: usa ciò che la barra ha già letto, che al telefono gira comunque (si disegna
// sempre, si vede solo da 1024 px). Prima della prima lettura il numero è 0.
const numeriLetti = new Map();
export const numeroLetto = id => Number((numeriLetti.get(id) || {}).numero) || 0;
export const EVENTO_NUMERI = 'llitalia:numeri';

// Il posto del modulo nella barra (dalla 0.62.0, rinnovo V7 e V8): sotto le voci
// dei moduli, sopra il nome. La shell lo tiene vuoto e lo svuota a ogni cambio
// di pagina (router.js); il modulo aperto ci mette ciò che gli serve (lo Stato
// fatture: l'elenco delle girate o dei risultati accanto alla fattura). Fuori
// dal PC la barra non si vede e il posto non c'è: `null`.
export function postoNellaBarra() {
  const posto = document.getElementById('barra-pezzo');
  if (!posto || !posto.parentElement || getComputedStyle(posto.parentElement).display === 'none') return null;
  return posto;
}
export function liberaPostoNellaBarra() {
  const posto = document.getElementById('barra-pezzo');
  if (!posto) return;
  posto.innerHTML = '';
  posto.hidden = true;
  chiediPaginaMinima(null);
}

// La barra si allarga a mano (Francesco, 17/12/2026: «Anche la barra di sinistra dovrebbe essere regolabile in
// larghezza»): la stessa maniglia delle colonne, sul suo bordo, con una misura sola per tutta l'app. Senza misura
// scelta valgono le tre di guscio.css. Alla pagina accanto resta sempre almeno ciò che ha già oggi a 1.024 px.
export const BARRA = { minimo: 200, massimo: 420, pagina: 808 };
// Lo spazio accanto alla barra da cui i riquadri vanno su due colonne: 24 + 520 + 24 + 520 + 24.
export const DUE_COLONNE = 1112;
// Una pagina che ha bisogno di più spazio (il PDF accanto) lo chiede qui: la barra si stringe a video finché serve, la
// misura ricordata resta. Si azzera da sé a ogni cambio di pagina, col posto nella barra.
let paginaMinima = BARRA.pagina;
let riadattaBarra = null;
export function chiediPaginaMinima(px) {
  paginaMinima = px || BARRA.pagina;
  if (riadattaBarra) riadattaBarra();
}
// Una misura fatta come se la barra avesse la larghezza di partenza; poi torna com'era, prima che si disegni niente.
// False se la barra non è stata allargata a mano.
export function conBarraDiPartenza(misura) {
  const { style } = document.documentElement;
  const px = style.getPropertyValue('--larg-barra');
  if (!px) return false;
  style.removeProperty('--larg-barra');
  try { return misura(); } finally { style.setProperty('--larg-barra', px); }
}
export function montaLarghezzaBarra(guscio, nav) {
  const radice = document.documentElement;
  const { maniglia, riadatta } = creaManiglia(guscio, {
    vista: 'barra', nome: 'moduli', etichetta: 'Larghezza della barra dei moduli', classe: 'barra-maniglia', scendi: false,
    colonna: () => nav, osserva: [nav], minimo: BARRA.minimo,
    massimo: () => Math.min(BARRA.massimo, radice.clientWidth - paginaMinima),
    applica: px => (px === null ? radice.style.removeProperty('--larg-barra') : radice.style.setProperty('--larg-barra', `${Math.round(px)}px`)),
    // Al telefono la barra non si vede, e la maniglia nemmeno.
    bordo: () => (nav.getClientRects().length ? nav.getBoundingClientRect().right : null),
  });
  // Da tastiera viene subito dopo la barra.
  nav.after(maniglia);
  riadattaBarra = riadatta;
  // Home e Impostazioni hanno due colonne solo se ci stanno accanto alla barra (core/guscio.css, «Due colonne di
  // riquadri da PC»). La finestra con la barra di scorrimento compresa, come la contava la regola di prima.
  const contaSpazio = () => {
    const spazio = nav.getClientRects().length ? window.innerWidth - nav.getBoundingClientRect().width : 0;
    radice.classList.toggle('pagina-due-colonne', spazio >= DUE_COLONNE);
  };
  const osservatore = new ResizeObserver(contaSpazio);
  osservatore.observe(guscio);
  osservatore.observe(nav);
  window.addEventListener('resize', contaSpazio);
  contaSpazio();
}

export function montaBarraModuli(nav, tuttiIModuli) {
  // Le voci si calcolano a ogni disegno: un modulo che diventa visibile a sessione
  // aperta (lo Stato fatture, abilitato da un link) compare senza ricaricare.
  const dati = new Map();
  let ultimoHtml = '';

  const voce = (href, icona, titolo, corrente, numero = 0, id = '') => `
    <a class="voce-moduli" href="${href}"${id ? ` data-modulo="${scappaHtml(id)}"` : ''}${corrente ? ' aria-current="page"' : ''}>
      <span class="voce-icona" aria-hidden="true">${icona}</span>
      <span class="voce-titolo">${scappaHtml(titolo)}</span>
      ${numero > 0 ? `<span class="voce-numero" aria-label="${numero} che toccano a te">${numero}</span>` : ''}
    </a>`;

  const disegna = () => {
    const moduli = tuttiIModuli.filter(visibile);
    const sopra = PRIMA_DEL_FILO.map(id => moduli.find(m => m.id === id)).filter(Boolean);
    const sotto = moduli.filter(m => !PRIMA_DEL_FILO.includes(m.id));
    const hash = (location.hash || '#/').split('?')[0];
    const inHome = hash === '#/' || hash === '#/home';
    const voci = m => {
      const d = dati.get(m.id) || {};
      const corrente = aperto(hash, m.id);
      const figli = corrente && Array.isArray(d.sotto) && d.sotto.length > 0 ? `
        <div class="barra-sotto">
          <p class="barra-sotto-titolo">Aperte per cantiere</p>
          ${d.sotto.map(f => `<a class="voce-cantiere" href="${f.href}" title="${scappaHtml(f.titolo)}"><span class="voce-cantiere-nome">${scappaHtml(f.titolo)}</span><span class="voce-cantiere-nota">${scappaHtml(f.nota)}</span></a>`).join('')}
        </div>` : '';
      return voce(`#/${m.id}`, m.icona, m.titolo, corrente, Number(d.numero) || 0, m.id) + figli;
    };
    // Prima del nome la barra non ha voci (dalla 0.62.0, prova a occhi nuovi,
    // rilievo 2): erano cliccabili e rimandavano in silenzio al benvenuto.
    const html = !impostazioniApp.autore ? '<p class="barra-operatore" id="barra-prima-del-nome">Scegli il tuo nome per iniziare.</p>' : `
      ${voce('#/home', '🏠', 'Home', inHome)}
      ${sopra.map(voci).join('')}
      <hr class="barra-filo">
      ${sotto.map(voci).join('')}`;
    // Tre parti: le voci (ridisegnate qui), il posto del modulo (suo, qui non si
    // tocca) e il nome in fondo.
    if (!nav.querySelector('.barra-voci')) {
      nav.innerHTML = '<div class="barra-voci"></div><div class="barra-pezzo" id="barra-pezzo" hidden></div><p class="barra-operatore" id="barra-nome"></p>';
    }
    const nome = nav.querySelector('#barra-nome');
    nome.textContent = impostazioniApp.autore || '';
    nome.hidden = !impostazioniApp.autore;
    // Niente da cambiare: la barra resta com'è e il fuoco non si perde. Se cambia,
    // la voce che aveva il fuoco lo riprende (si riconosce dall'indirizzo).
    const vociEl = nav.querySelector('.barra-voci');
    if (html === ultimoHtml && vociEl.childElementCount > 0) return;
    ultimoHtml = html;
    const href = vociEl.contains(document.activeElement) ? document.activeElement.getAttribute('href') : null;
    vociEl.innerHTML = html;
    if (href) {
      const viva = [...vociEl.querySelectorAll('a')].find(a => a.getAttribute('href') === href);
      if (viva) viva.focus();
    }
  };

  const rileggi = async () => {
    const turno = ++ultimoDisegno;
    await Promise.all(tuttiIModuli.filter(visibile).filter(m => typeof m.perBarra === 'function').map(async m => {
      try { dati.set(m.id, await m.perBarra()); } catch { dati.delete(m.id); }
    }));
    if (turno === ultimoDisegno) {
      numeriLetti.clear();
      for (const [id, d] of dati) numeriLetti.set(id, d);
      disegna();
      window.dispatchEvent(new CustomEvent(EVENTO_NUMERI));
    }
  };

  disegna();
  window.addEventListener('hashchange', () => { disegna(); rileggi(); });
  // Il modulo avvisa quando l'elenco cambia (lettura, passo arrivato).
  window.addEventListener('llitalia:elenco', rileggi);
  // Il nome scelto al benvenuto (dalla 0.62.0): prima la barra è senza voci.
  window.addEventListener('llitalia:nome', disegna);
  rileggi();
  return { ridisegna: disegna, rileggi };
}
