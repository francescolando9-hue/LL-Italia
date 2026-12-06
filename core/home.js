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
  // Da PC (0.53.0, alternativa A scelta da Francesco il 06/12/2026): «Tocca a te» a
  // sinistra, alta quanto la finestra, e le tessere 2×2 a destra. Il modulo che
  // disegna «Tocca a te» sa che qui c'è spazio (secondo argomento `{ pc: true }`) e mostra tutte
  // le segnalazioni; senza niente da dire la colonna sparisce.
  if (daPc()) {
    el.classList.add('vista-larga');
    el.innerHTML = `
      <div class="home-pc senza-tocca">
        ${inCima.map(m => `<div class="in-cima" data-modulo="${scappaHtml(m.id)}" data-pc="1"></div>`).join('')}
        <div class="moduli-pc">
          <h2 class="tenue">Moduli</h2>
          <nav class="griglia-moduli">${tessere}</nav>
        </div>
      </div>`;
    const contenitore = el.querySelector('.home-pc');
    for (const modulo of inCima) {
      const riquadro = el.querySelector(`.in-cima[data-modulo="${modulo.id}"]`);
      // La colonna compare appena il modulo ci disegna qualcosa (prima con
      // l'ultimo elenco salvato, poi con quello riletto) e sparisce se si svuota.
      new MutationObserver(() => {
        contenitore.classList.toggle('senza-tocca', riquadro.innerHTML.trim() === '');
      }).observe(riquadro, { childList: true });
      Promise.resolve().then(() => modulo.inCima(riquadro, { pc: true })).catch(() => { riquadro.innerHTML = ''; });
    }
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
