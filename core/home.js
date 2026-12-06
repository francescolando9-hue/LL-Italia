// Home/launcher della shell: una tessera per modulo.
//
// Dalla 0.43.0 un modulo può dichiarare `inCima(el)`: la home gli dà un
// riquadro sopra le tessere, e il modulo ci disegna quello che chi apre l'app
// deve vedere subito — oggi «Tocca a te» delle Segnalazioni. Il modulo decide
// se disegnare qualcosa: senza niente da dire il riquadro resta vuoto e la
// home è quella di prima. La shell non sa cosa ci finisce dentro.
import { scappaHtml } from './impostazioni.js';
import { daPc } from './schermo.js';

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

export function vistaHome(el, tuttiIModuli) {
  const moduli = tuttiIModuli.filter(sicuro);
  const inCima = moduli.filter(m => typeof m.inCima === 'function');
  const tessere = moduli.map(modulo => `
    <a class="tessera" href="#/${modulo.id}">
      <span class="icona" aria-hidden="true">${modulo.icona}</span>
      <span>
        <span class="nome">${scappaHtml(modulo.titolo)}</span>
        <p class="descrizione">${scappaHtml(modulo.descrizione)}</p>
      </span>
    </a>
  `).join('');
  // Da PC (dalla 0.54.0, decisione di Francesco del 06/12/2026: «perchè ho due
  // volte i moduli, non ha senso»): niente tessere e niente titolo «Moduli», che
  // stanno già nella barra laterale. Una colonna sola, centrata, larga al massimo
  // 72 caratteri, con ciò che i moduli disegnano in cima (`{ pc: true }`: c'è
  // spazio, il modulo mostra tutto). La pagina scorre intera; ogni riquadro è
  // alto quanto il suo contenuto. Se nessun modulo ha niente da dire, una riga
  // rimanda alla barra: la pagina non resta bianca.
  if (daPc()) {
    el.classList.add('vista-larga', 'vista-scorre');
    el.innerHTML = `
      <div class="home-pc">
        ${inCima.map(m => `<div class="in-cima" data-modulo="${scappaHtml(m.id)}" data-pc="1"></div>`).join('')}
        <p class="tenue home-pc-vuota" id="home-pc-vuota">Scegli un modulo dalla barra a sinistra.</p>
      </div>`;
    const contenitore = el.querySelector('.home-pc');
    const riquadri = [...el.querySelectorAll('.in-cima')];
    const vuoti = () => riquadri.every(r => r.innerHTML.trim() === '');
    // La riga «Scegli un modulo» compare solo quando TUTTI i moduli hanno
    // risposto senza disegnare niente: mentre leggono (la coda in IndexedDB) non
    // si mostra una frase che fra un attimo sarebbe falsa (revisore, 0.54.0).
    // Se poi un modulo disegna o svuota il suo riquadro, la riga segue.
    let risposto = false;
    const guarda = () => contenitore.classList.toggle('senza-niente', risposto && vuoti());
    const chiamate = inCima.map(modulo => {
      const riquadro = el.querySelector(`.in-cima[data-modulo="${modulo.id}"]`);
      new MutationObserver(guarda).observe(riquadro, { childList: true });
      return Promise.resolve().then(() => modulo.inCima(riquadro, { pc: true })).catch(() => { riquadro.innerHTML = ''; });
    });
    Promise.allSettled(chiamate).then(() => { risposto = true; guarda(); });
    return;
  }
  el.innerHTML = `
    ${inCima.map(m => `<div class="in-cima" data-modulo="${scappaHtml(m.id)}"></div>`).join('')}
    <h2 class="tenue" style="margin:4px 4px 12px">Moduli</h2>
    <nav class="griglia-moduli">${tessere}</nav>
  `;
  for (const modulo of inCima) {
    const riquadro = el.querySelector(`.in-cima[data-modulo="${modulo.id}"]`);
    // Un modulo che sbaglia qui non deve togliere la home a nessuno.
    Promise.resolve().then(() => modulo.inCima(riquadro)).catch(() => { riquadro.innerHTML = ''; });
  }
}
