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

// L'ordine della barra: i moduli che contano per primi, poi il filo, poi quelli
// che si usano in cantiere. Un modulo non elencato va dopo il filo.
// Dalla 0.62.0 (P4, Francesco 08/12/2026) il Magazzino sta nel primo gruppo,
// dopo Stato fatture: si guarda e si decide, non si manda dal cantiere.
const PRIMA_DEL_FILO = ['segnalazioni', 'stato-fatture', 'magazzino'];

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
      ${sotto.map(voci).join('')}
      <p class="barra-operatore">${scappaHtml(impostazioniApp.autore || '')}</p>`;
    // Niente da cambiare: la barra resta com'è e il fuoco non si perde. Se cambia,
    // la voce che aveva il fuoco lo riprende (si riconosce dall'indirizzo).
    if (html === ultimoHtml && nav.childElementCount > 0) return;
    ultimoHtml = html;
    const href = nav.contains(document.activeElement) ? document.activeElement.getAttribute('href') : null;
    nav.innerHTML = html;
    if (href) {
      const viva = [...nav.querySelectorAll('a')].find(a => a.getAttribute('href') === href);
      if (viva) viva.focus();
    }
  };

  const rileggi = async () => {
    const turno = ++ultimoDisegno;
    await Promise.all(tuttiIModuli.filter(visibile).filter(m => typeof m.perBarra === 'function').map(async m => {
      try { dati.set(m.id, await m.perBarra()); } catch { dati.delete(m.id); }
    }));
    if (turno === ultimoDisegno) disegna();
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
