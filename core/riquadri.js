// Riquadri spostabili delle pagine da PC (dalla 0.62.0).
//
// Decisione di Francesco dell'08/12/2026 alle 23:30: funzione comune delle
// pagine da PC, una disposizione di base uguale per tutti; si comincia da
// Stato fatture. Forma: DESIGN.md, «Riquadri spostabili» (Designer, 23:42).
// Scelte di funzionamento (risposta dello Sviluppo, 08/12 23:46):
// - si salva sul dispositivo, in localStorage, per pagina e per fascia di
//   larghezza (1024–1619 e da 1620); niente server, niente registro;
// - niente librerie: pointer events (mouse, tocco e penna vanno per la stessa
//   strada) e, per ogni colonna, un elenco ordinato di riquadri;
// - tastiera: Tab fino alla maniglia, Invio per prendere, frecce per spostare,
//   Invio per lasciare, Esc per annullare; il posto nuovo si annuncia;
// - se l'elenco dei riquadri salvato non coincide con quello della pagina, si
//   torna alla base senza messaggi; se la disposizione non entra nella
//   finestra, si torna alla base e lo si dice; se basta stringere la barra di
//   sinistra, si dice quello (Designer, 29/12/2026 19:38).
// Si sposta solo dentro il momento «Disponi la pagina»: fuori niente si prende,
// perché ci sono PC a tocco.
//
// La pagina dichiara colonne, riquadri (con la larghezza minima) e la base;
// questo pezzo non sa niente di cosa c'è dentro i riquadri.

const PREFISSO = 'llitalia.riquadri.';
export const DA_PC = 1024;
export const FRASE_NON_ENTRA = 'La tua disposizione non entra: c’è quella di base.';
export const FRASE_BARRA_LARGA = 'Con la barra così larga la tua disposizione non entra: stringila e torna.';

export function fascia(larghezza = window.innerWidth) {
  return larghezza >= 1620 ? 'da1620' : '1024-1619';
}

const chiaveDi = pagina => `${PREFISSO}${pagina}.${fascia()}`;

export function leggiDisposizione(pagina) {
  try { return JSON.parse(localStorage.getItem(chiaveDi(pagina)) || 'null'); } catch { return null; }
}

// Una disposizione vale se nomina ogni riquadro della pagina una volta sola,
// nelle colonne della pagina.
export function disposizioneValida(disp, idColonne, idRiquadri) {
  if (!disp || typeof disp !== 'object' || !disp.colonne || typeof disp.colonne !== 'object') return false;
  const attesi = [...idRiquadri].sort().join('|');
  if (!Array.isArray(disp.riquadri) || [...disp.riquadri].sort().join('|') !== attesi) return false;
  if (Object.keys(disp.colonne).sort().join('|') !== [...idColonne].sort().join('|')) return false;
  if (!Object.values(disp.colonne).every(v => Array.isArray(v) && v.every(x => typeof x === 'string'))) return false;
  const tutti = Object.values(disp.colonne).flat();
  return Array.isArray(tutti) && tutti.length === idRiquadri.length && [...tutti].sort().join('|') === attesi;
}

const icona = '<svg class="rq-presa" viewBox="0 0 16 16" width="20" height="20" aria-hidden="true" focusable="false"><circle cx="5.5" cy="3.5" r="1.4"/><circle cx="10.5" cy="3.5" r="1.4"/><circle cx="5.5" cy="8" r="1.4"/><circle cx="10.5" cy="8" r="1.4"/><circle cx="5.5" cy="12.5" r="1.4"/><circle cx="10.5" cy="12.5" r="1.4"/></svg>';

const scappa = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// `conPiuSpazio(misura)`: fa la misura con lo spazio che la pagina avrebbe se la persona lo liberasse (la barra di
// sinistra alla larghezza di partenza), rimette tutto com'era e dà il risultato; false se non c'è niente da liberare.
export function creaRiquadri({ pagina, contenitore, colonne, riquadri, base, comandi, avvisi = null, dopo = () => {}, conPiuSpazio = () => false }) {
  const idColonne = colonne.map(c => c.id);
  const idRiquadri = riquadri.map(r => r.id);
  const perId = new Map(riquadri.map(r => [r.id, r]));
  const colonnaDi = new Map(colonne.map(c => [c.id, c]));
  const annuncio = document.createElement('p');
  annuncio.className = 'rq-annuncio';
  annuncio.setAttribute('aria-live', 'polite');
  contenitore.after(annuncio);
  let inMomento = false;
  let primaDelMomento = null;
  let preso = null;          // da tastiera: { id, partenza }
  let trascina = null;       // col puntatore
  const inerti = [];
  let scelta = null;         // l'ultima lasciata con «Fatto», per la sua fascia: vale anche se la memoria è piena
  let baseChiesta = false;   // dentro il momento si è premuto «Disposizione di base»

  const attuale = () => ({
    riquadri: [...idRiquadri],
    colonne: Object.fromEntries(colonne.map(c => [c.id, [...c.el.children].filter(e => e.dataset.riquadro).map(e => e.dataset.riquadro)])),
  });
  const copia = d => JSON.parse(JSON.stringify(d));
  const stessa = (d, e) => idColonne.every(k => d.colonne[k].join('|') === e.colonne[k].join('|'));
  function disponi(d) {
    for (const c of colonne) for (const id of d.colonne[c.id]) c.el.append(perId.get(id).el);
    dopo();
  }
  // Ogni riquadro solo dove la colonna è larga abbastanza per lui.
  const larga = c => c.el.getBoundingClientRect().width;
  const ammessa = (idCol, idRq) => larga(colonnaDi.get(idCol)) + 0.5 >= (perId.get(idRq).minimo || 0);
  const entra = d => idColonne.every(k => d.colonne[k].every(id => ammessa(k, id)));
  const dici = t => { annuncio.textContent = ''; requestAnimationFrame(() => { annuncio.textContent = t; }); };
  function avvisa(testo) {
    if (!avvisi || avvisi.textContent === testo) return;
    avvisi.innerHTML = testo ? `<p class="avviso avviso-info rq-avviso">${testo}</p>` : '';
  }

  // La salvata se vale ed entra, se no la base: all'apertura e ogni volta che cambia lo spazio (la finestra, la barra di
  // sinistra). La salvata non si tocca mai: quando rientra, torna da sé. Prima si riadattano le colonne, poi si misura:
  // appena la finestra si stringe la scheda è ancora larga, e il PDF sembrava non entrare anche a chi non ha mai spostato
  // niente (29/12/2026). Lo spazio delle colonne non dipende da dove stanno i riquadri, quindi si prova senza spostarli:
  // un riquadro spostato ricarica il PDF, e si sposta solo se la disposizione cambia davvero.
  function entrerebbe(d) {
    const si = conPiuSpazio(() => { dopo(); return entra(d); });
    dopo();
    return si;
  }
  function applica() {
    dopo();
    const salvata = scelta && scelta.fascia === fascia() ? scelta.disposizione : leggiDisposizione(pagina);
    const vale = disposizioneValida(salvata, idColonne, idRiquadri);
    const voluta = vale && entra(salvata) ? salvata : base;
    if (!stessa(attuale(), voluta)) disponi(voluta);
    if (!vale || stessa(salvata, voluta)) avvisa('');
    else avvisa(entrerebbe(salvata) ? FRASE_BARRA_LARGA : FRASE_NON_ENTRA);
  }

  // --- Il momento «Disponi la pagina» ----------------------------------------
  function disegnaComandi() {
    if (window.innerWidth < DA_PC) { comandi.innerHTML = ''; return; }
    comandi.innerHTML = inMomento
      ? `<button type="button" class="btn btn-secondario" id="rq-base">Disposizione di base</button>
         <button type="button" class="btn btn-secondario" id="rq-annulla">Annulla</button>
         <button type="button" class="btn btn-primario" id="rq-fatto">Fatto</button>`
      : '<button type="button" class="btn btn-secondario" id="rq-disponi">Disponi la pagina</button>';
    const su = (id, fn) => { const b = comandi.querySelector(id); if (b) b.addEventListener('click', fn); };
    su('#rq-disponi', apri);
    su('#rq-base', () => { baseChiesta = true; disponi(base); dici('Disposizione di base.'); });
    su('#rq-annulla', () => { disponi(primaDelMomento); chiudi(); });
    su('#rq-fatto', () => {
      const d = attuale();
      // «Fatto» senza aver spostato niente non riscrive: con la base al posto di una salvata che non entra la perderebbe.
      if (baseChiesta || !stessa(d, primaDelMomento)) {
        scelta = { fascia: fascia(), disposizione: d };
        try { localStorage.setItem(chiaveDi(pagina), JSON.stringify(d)); } catch { /* memoria piena: resta per questa volta */ }
      }
      chiudi();
    });
  }
  function apri() {
    inMomento = true;
    baseChiesta = false;
    primaDelMomento = attuale();
    avvisa('');
    contenitore.classList.add('rq-disponi');
    for (const r of riquadri) {
      for (const figlio of r.el.children) { if (!figlio.inert) { figlio.inert = true; inerti.push(figlio); } }
      const m = document.createElement('div');
      m.className = 'rq-maniglia';
      m.tabIndex = 0;
      m.setAttribute('role', 'button');
      m.setAttribute('aria-roledescription', 'riquadro da spostare');
      m.dataset.per = r.id;
      m.innerHTML = `${icona}<span class="rq-nome">${scappa(r.nome)}</span>`;
      m.addEventListener('pointerdown', e => inizia(e, r));
      m.addEventListener('keydown', e => tasto(e, r));
      // Uscire dalla maniglia con un riquadro preso lo lascia dov'è: con Tab si
      // passa a un altro riquadro senza restare bloccati.
      // Spostare il riquadro nel documento toglie il fuoco per un attimo (le
      // frecce lo rimettono subito): si guarda dopo, non nel momento.
      m.addEventListener('blur', () => setTimeout(() => {
        if (preso && preso.id === r.id && m.isConnected && document.activeElement !== m) lascia(r, m, `${r.nome} lasciato. ${descrivi(r)}`, false);
      }, 0));
      r.el.prepend(m);
    }
    disegnaComandi();
    const prima = comandi.querySelector('#rq-fatto');
    if (prima) prima.focus();
  }
  function chiudi() {
    if (trascina) trascina.annulla();
    inMomento = false;
    preso = null;
    contenitore.classList.remove('rq-disponi', 'rq-in-corso');
    for (const m of contenitore.querySelectorAll('.rq-maniglia')) m.remove();
    for (const f of inerti.splice(0)) f.inert = false;
    for (const r of riquadri) r.el.classList.remove('rq-preso');
    disegnaComandi();
    const b = comandi.querySelector('#rq-disponi');
    if (b) b.focus();
    // Lo spazio può essere cambiato mentre si disponeva.
    applica();
  }

  // --- Col puntatore ----------------------------------------------------------
  function postoSotto(x, y, idRq) {
    for (const c of colonne) {
      const r = c.el.getBoundingClientRect();
      if (x < r.left || x > r.right || !ammessa(c.id, idRq)) continue;
      const altri = [...c.el.children].filter(e => e.dataset.riquadro && e.dataset.riquadro !== idRq);
      let indice = altri.length;
      for (let i = 0; i < altri.length; i++) {
        const q = altri[i].getBoundingClientRect();
        if (y < q.top + q.height / 2) { indice = i; break; }
      }
      return { colonna: c, indice, prima: altri[indice] || null };
    }
    return null;
  }
  function inizia(e, r) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    const maniglia = e.currentTarget;
    maniglia.setPointerCapture(e.pointerId);
    const alto = r.el.getBoundingClientRect().height;
    const partenza = document.createElement('div');
    partenza.className = 'rq-partenza';
    partenza.style.height = `${Math.round(alto)}px`;
    const posto = document.createElement('div');
    posto.className = 'rq-posto';
    const fantasma = document.createElement('div');
    fantasma.className = 'rq-fantasma';
    fantasma.innerHTML = `<div class="rq-maniglia">${icona}<span class="rq-nome">${scappa(r.nome)}</span></div>${r.riassunto ? `<p>${r.riassunto()}</p>` : ''}`;
    document.body.append(fantasma);
    const origine = { colonna: r.el.parentElement, prima: r.el.nextElementSibling };
    r.el.before(partenza);
    r.el.classList.add('rq-in-viaggio');
    contenitore.classList.add('rq-in-corso');
    for (const c of colonne) c.el.classList.toggle('rq-ammessa', ammessa(c.id, r.id));
    trascina = { r, maniglia, partenza, posto, fantasma, origine, bersaglio: null };
    const muovi = ev => {
      fantasma.style.transform = `translate(${Math.round(ev.clientX + 12)}px, ${Math.round(ev.clientY + 12)}px)`;
      const b = postoSotto(ev.clientX, ev.clientY, r.id);
      trascina.bersaglio = b;
      if (!b) { posto.remove(); return; }
      if (b.prima) b.prima.before(posto); else b.colonna.el.append(posto);
    };
    // Finisce una volta sola: col rilascio, con l'annullamento del sistema, con
    // la cattura persa (maniglia tolta, finestra cambiata) o con chiudi().
    const fine = ev => {
      if (!trascina || trascina.r !== r) return;
      maniglia.removeEventListener('pointermove', muovi);
      maniglia.removeEventListener('pointerup', fine);
      maniglia.removeEventListener('pointercancel', fine);
      maniglia.removeEventListener('lostpointercapture', fine);
      const b = ev.type === 'pointerup' ? trascina.bersaglio : null;
      if (b) posto.replaceWith(r.el);
      else if (origine.prima && origine.prima.parentElement === origine.colonna) origine.prima.before(r.el);
      else origine.colonna.append(r.el);
      posto.remove(); partenza.remove(); fantasma.remove();
      r.el.classList.remove('rq-in-viaggio');
      contenitore.classList.remove('rq-in-corso');
      for (const c of colonne) c.el.classList.remove('rq-ammessa');
      trascina = null;
      if (b) dici(descrivi(r));
      dopo();
    };
    muovi(e);
    maniglia.addEventListener('pointermove', muovi);
    maniglia.addEventListener('pointerup', fine);
    maniglia.addEventListener('pointercancel', fine);
    maniglia.addEventListener('lostpointercapture', fine);
    trascina.annulla = () => fine({ type: 'annulla' });
  }

  // --- Da tastiera ------------------------------------------------------------
  function descrivi(r) {
    const col = r.el.parentElement;
    const i = colonne.findIndex(c => c.el === col);
    const nella = [...col.children].filter(e => e.dataset.riquadro);
    return `${r.nome}: colonna ${i + 1} di ${colonne.length}, posto ${nella.indexOf(r.el) + 1} di ${nella.length}.`;
  }
  function tasto(e, r) {
    const maniglia = e.currentTarget;
    if (!preso) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        preso = { id: r.id, partenza: attuale() };
        r.el.classList.add('rq-preso');
        maniglia.setAttribute('aria-pressed', 'true');
        dici(`${r.nome} preso. ${descrivi(r)}`);
      }
      return;
    }
    if (preso.id !== r.id) return;
    const col = r.el.parentElement;
    const i = colonne.findIndex(c => c.el === col);
    const nella = [...col.children].filter(x => x.dataset.riquadro);
    const pos = nella.indexOf(r.el);
    let mosso = false;
    if (e.key === 'ArrowUp' && pos > 0) { nella[pos - 1].before(r.el); mosso = true; }
    else if (e.key === 'ArrowDown' && pos < nella.length - 1) { nella[pos + 1].after(r.el); mosso = true; }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const passo = e.key === 'ArrowLeft' ? -1 : 1;
      for (let k = i + passo; k >= 0 && k < colonne.length; k += passo) {
        if (!ammessa(colonne[k].id, r.id)) continue;
        const dest = [...colonne[k].el.children].filter(x => x.dataset.riquadro);
        if (dest[pos]) dest[pos].before(r.el); else colonne[k].el.append(r.el);
        mosso = true;
        break;
      }
      if (!mosso) dici(`${r.nome}: da questa parte non c’è una colonna larga abbastanza.`);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      lascia(r, maniglia, `${r.nome} lasciato. ${descrivi(r)}`);
      return;
    } else if (e.key === 'Escape') {
      e.preventDefault();
      disponi(preso.partenza);
      lascia(r, maniglia, `${r.nome} rimesso dov’era.`);
      return;
    }
    if (mosso) {
      e.preventDefault();
      maniglia.focus();
      dici(descrivi(r));
      dopo();
    }
  }
  function lascia(r, maniglia, frase, fuoco = true) {
    preso = null;
    r.el.classList.remove('rq-preso');
    maniglia.removeAttribute('aria-pressed');
    if (fuoco) maniglia.focus();
    dici(frase);
  }

  // Si cambia fascia (o si scende sotto i 1024): si rilegge la disposizione.
  let fasciaDi = window.innerWidth < DA_PC ? 'telefono' : fascia();
  const alRidimensionare = () => {
    if (!contenitore.isConnected) { smetti(); return; }
    const ora = window.innerWidth < DA_PC ? 'telefono' : fascia();
    // Dentro la stessa fascia guarda l'osservatore dello spazio, qui sotto.
    if (ora === fasciaDi) return;
    fasciaDi = ora;
    if (inMomento) { disponi(primaDelMomento); chiudi(); }
    if (ora === 'telefono') { disponi(base); avvisa(''); disegnaComandi(); return; }
    applica();
    disegnaComandi();
  };
  window.addEventListener('resize', alRidimensionare);
  // Dentro la stessa fascia lo spazio cambia con la finestra e con la barra di sinistra, che si trascina: si guarda la
  // larghezza del contenitore, un attimo dopo che si è fermata. Se la salvata non entra più c'è la base e lo si dice
  // (revisore, 09/12); se rientra, torna.
  let larghezzaVista = 0;
  let attesa = 0;
  const osservatore = new ResizeObserver(() => {
    clearTimeout(attesa);
    attesa = setTimeout(() => {
      if (!contenitore.isConnected) { smetti(); return; }
      const ora = Math.round(contenitore.getBoundingClientRect().width);
      if (inMomento || ora === 0 || ora === larghezzaVista || window.innerWidth < DA_PC) return;
      larghezzaVista = ora;
      applica();
    }, 150);
  });
  function smetti() {
    clearTimeout(attesa);
    osservatore.disconnect();
    window.removeEventListener('resize', alRidimensionare);
    annuncio.remove();
  }

  for (const r of riquadri) { r.el.dataset.riquadro = r.id; r.el.classList.add('rq'); }
  if (window.innerWidth >= DA_PC) applica(); else disponi(base);
  disegnaComandi();
  osservatore.observe(contenitore);
  return {
    applica,
    attuale,
    get inMomento() { return inMomento; },
    distruggi: smetti,
  };
}
