// Le larghezze delle colonne a trascinamento (dalla 0.61.0). Francesco,
// 08/12/2026: «devo poter gestire la larghezza delle varie colonne a piacimento
// con un drag molto semplice». Solo da PC. Dal 29/12/2026 sta in core/: la usano
// lo Stato fatture e il Giro fatture. Gli stili sono in core/ui.css; le classi tengono il
// prefisso `sf-` con cui sono nate.
//
// Una maniglia sta sopra lo stacco fra due colonne (non sposta niente: è
// posata sopra, in assoluto, nel contenitore). Trascinata cambia la larghezza
// di una colonna, fra un minimo e il massimo che lascia la minima delle altre;
// doppio clic o Home la riportano alla misura di partenza; ← → la muovono di
// 16 px. Le misure si ricordano nel browser (localStorage), per vista e per
// colonna: niente sul server, niente dati delle fatture.
// Aspetto (Designer, 08/12 20:34 e 29/12/2026 17:48): a riposo una presa coi tre
// puntini; al passaggio e durante il trascinamento anche il filo da 3 px. Nelle
// intestazioni solo il filo, al passaggio.

export const CHIAVE = 'llitalia.larghezze';
export const PASSO = 16;
export const SUGGERIMENTO = 'Trascina per cambiare la larghezza. Doppio clic: misura di partenza.';

function tutte() {
  try {
    const v = JSON.parse(localStorage.getItem(CHIAVE));
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

// La misura ricordata, o null.
export function ricordata(vista, nome) {
  const v = (tutte()[vista] || {})[nome];
  return Number.isFinite(v) && v > 0 ? Math.round(v) : null;
}

export function ricorda(vista, nome, px) {
  const t = tutte();
  t[vista] = { ...(t[vista] || {}) };
  if (px === null) delete t[vista][nome];
  else t[vista][nome] = Math.round(px);
  try {
    localStorage.setItem(CHIAVE, JSON.stringify(t));
  } catch {
    // Spazio pieno o modalità privata: la misura vale finché la pagina è aperta.
  }
}

// Fra il minimo e il massimo; un massimo sotto il minimo lascia il minimo.
export function stringi(px, minimo, massimo) {
  return Math.round(Math.max(minimo, Math.min(px, Math.max(minimo, massimo))));
}

// Una maniglia. `contenitore` deve avere `position: relative`.
//   colonna   () → l'elemento di cui si legge la larghezza
//   applica   (px | null) → imposta la larghezza (null = quella di partenza)
//   bordo     () → la x (nel contenitore) dove sta la maniglia, o null se non c'è
//   minimo    px, o () → px; massimo () → px
//   verso     +1 se trascinando a destra la colonna si allarga, -1 al contrario
//   osserva   altri elementi che, cambiando misura, spostano la maniglia
//   scorre    l'elemento che scorre: la maniglia sta nella parte visibile del
//             contenitore, coi puntini a metà (Designer, 08/12 20:34)
//   scendi    false se la misura di partenza la decide per intero chi chiama:
//             senza misura ricordata qui non si stringe niente
//   etichetta il nome per chi usa il lettore di schermo
//   suggerimento  la frase al passaggio ('' nelle intestazioni)
// Le misure ricordate scendono fino alla minima quando lo spazio si stringe, e
// tornano su quando si allarga: mai scorrimento orizzontale.
export function creaManiglia(contenitore, {
  vista, nome, colonna, applica, bordo, minimo: min, massimo, verso = 1, classe = '', osserva = [], scorre = null,
  scendi = true, etichetta = 'Larghezza della colonna', suggerimento = SUGGERIMENTO,
}) {
  const minimo = () => (typeof min === 'function' ? min() : min);
  const m = document.createElement('div');
  m.className = `sf-maniglia ${classe}`.trim();
  m.setAttribute('role', 'separator');
  m.setAttribute('aria-orientation', 'vertical');
  m.setAttribute('aria-label', etichetta);
  if (suggerimento) m.title = suggerimento;
  m.tabIndex = 0;
  m.dataset.colonna = nome;
  m.innerHTML = '<span class="sf-maniglia-filo" aria-hidden="true"></span><span class="sf-maniglia-punti" aria-hidden="true"><i></i><i></i><i></i></span>';
  contenitore.appendChild(m);

  const larghezza = () => {
    const c = colonna();
    return c ? Math.round(c.getBoundingClientRect().width) : 0;
  };
  const posa = () => {
    if (!m.isConnected) return;
    const x = bordo();
    m.hidden = x === null || x === undefined;
    if (m.hidden) return;
    m.style.left = `${Math.round(x)}px`;
    if (scorre) {
      const r = contenitore.getBoundingClientRect();
      const v = scorre.getBoundingClientRect();
      const su = Math.max(r.top, v.top, 0);
      const giu = Math.min(r.bottom, v.bottom, window.innerHeight);
      m.style.top = `${Math.round(su - r.top)}px`;
      m.style.height = `${Math.max(0, Math.round(giu - su))}px`;
      m.style.bottom = 'auto';
    }
    m.setAttribute('aria-valuenow', String(larghezza()));
    m.setAttribute('aria-valuemin', String(Math.round(minimo())));
    m.setAttribute('aria-valuemax', String(Math.round(Math.max(minimo(), massimo()))));
  };
  const imposta = px => {
    applica(px);
    posa();
  };
  let inizio = null;
  // La misura ricordata, stretta allo spazio di adesso.
  const riadatta = () => {
    if (inizio || !m.isConnected) return;
    if (bordo() !== null) {
      const r = ricordata(vista, nome);
      if (r) applica(stringi(r, minimo(), massimo()));
      else {
        // Anche la misura di partenza scende, se non c'è posto (senza ricordarla).
        applica(null);
        if (scendi && larghezza() > massimo()) applica(stringi(larghezza(), minimo(), massimo()));
      }
    }
    posa();
  };

  m.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    m.setPointerCapture(e.pointerId);
    inizio = { x: e.clientX, px: larghezza(), mossa: false };
    m.classList.add('sf-maniglia-presa');
    document.documentElement.classList.add('sf-trascina');
  });
  m.addEventListener('pointermove', e => {
    if (!inizio || (!inizio.mossa && e.clientX === inizio.x)) return;
    inizio.mossa = true;
    imposta(stringi(inizio.px + (e.clientX - inizio.x) * verso, minimo(), massimo()));
  });
  const lascia = () => {
    if (!inizio) return;
    const { mossa } = inizio;
    inizio = null;
    m.classList.remove('sf-maniglia-presa');
    document.documentElement.classList.remove('sf-trascina');
    // Un clic senza spostarla non è una misura scelta.
    if (mossa) ricorda(vista, nome, larghezza());
  };
  m.addEventListener('pointerup', lascia);
  m.addEventListener('pointercancel', lascia);
  // Se il browser toglie il mouse alla maniglia, il trascinamento finisce lì: mai una maniglia che resta attaccata.
  m.addEventListener('lostpointercapture', lascia);
  // Un clic sulla maniglia non arriva a ciò che sta sotto (l'intestazione non ordina).
  m.addEventListener('click', e => e.stopPropagation());
  const riporta = () => {
    ricorda(vista, nome, null);
    imposta(null);
  };
  m.addEventListener('dblclick', e => {
    e.stopPropagation();
    riporta();
  });
  m.addEventListener('keydown', e => {
    const passo = e.key === 'ArrowRight' ? PASSO : e.key === 'ArrowLeft' ? -PASSO : 0;
    if (e.key === 'Home') {
      e.preventDefault();
      riporta();
    } else if (passo) {
      e.preventDefault();
      imposta(stringi(larghezza() + passo * verso, minimo(), massimo()));
      ricorda(vista, nome, larghezza());
    }
  });
  // Le altre colonne cambiano (finestra, striscia, PDF aperto): la maniglia segue.
  let attesa = 0;
  const poi = () => {
    if (attesa) return;
    attesa = requestAnimationFrame(() => {
      attesa = 0;
      riadatta();
    });
  };
  const osservatore = new ResizeObserver(poi);
  osservatore.observe(contenitore);
  for (const x of osserva) if (x) osservatore.observe(x);
  if (scorre) scorre.addEventListener('scroll', posa, { passive: true });
  riadatta();
  return {
    maniglia: m, posa, riadatta, imposta,
    togli: () => {
      osservatore.disconnect();
      if (scorre) scorre.removeEventListener('scroll', posa);
      m.remove();
    },
  };
}
