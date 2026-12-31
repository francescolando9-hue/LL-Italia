'use strict';
// Scansioni della pagina che si fanno dentro il browser (page.evaluate), uguali
// per ogni collaudo che guarda una schermata: contrasti e dimensione dei testi,
// zone da toccare, distanza fra due cose da toccare. Stanno qui, e non nel
// collaudo 44, perché le usano anche le pagine dello Stato fatture (collaudo 42):
// due copie dello stesso controllo divergono (capitolo «App di cantiere» del
// Designer, 0.51.1).
//
// Ogni funzione è autosufficiente: viene serializzata e girata nella pagina, non
// può usare niente di quello che sta fuori da lei.

// Contrasto di ogni testo ≥ 4,5:1 (3:1 se grande), dimensione ≥ 14 px, colore
// del testo d'esempio dei campi ≥ 4,5:1. Restituisce anche TUTTE le misure
// (`tutti`), per chi scrive il file delle misure.
const SCANSIONE_TESTI = () => {
  const parse = c => {
    const m = c.match(/[\d.]+/g).map(Number);
    return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 };
  };
  const sopra = (p, s) => ({
    r: p.r * p.a + s.r * (1 - p.a), g: p.g * p.a + s.g * (1 - p.a), b: p.b * p.a + s.b * (1 - p.a), a: 1,
  });
  const lum = c => {
    const f = v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const SU_FOTO = 'img, video, canvas, .foto-anteprima, .bolle-anteprima, .segn-mini, .fotocamera, .bolle-visore, .segn-intera, .segn-miniatura';
  const fondoDi = el => {
    const strati = [];
    for (let e = el; e; e = e.parentElement) {
      if (e !== el && e.matches(SU_FOTO)) return null;
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c.a > 0) { strati.push(c); if (c.a === 1) break; }
    }
    let f = { r: 255, g: 255, b: 255, a: 1 };
    for (const s of strati.reverse()) f = sopra(s, f);
    return f;
  };
  const nome = e => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.className && typeof e.className === 'string' ? `.${e.className.trim().split(/\s+/).join('.')}` : ''}`;
  const visibile = e => {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const s = getComputedStyle(e);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
  };
  const rapporto = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const candidati = new Set();
  const radice = document.querySelector('#vista');
  for (const e of [document.querySelector('.testata'), radice, ...radice.querySelectorAll('*'), ...document.querySelectorAll('.barra-comandi, .barra-comandi *, .barra-aggiornamento, .barra-aggiornamento *')]) {
    if (!e || ['SCRIPT', 'STYLE', 'OPTION', 'OPTGROUP', 'svg', 'path'].includes(e.tagName)) continue;
    const proprio = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (proprio || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.tagName)) candidati.add(e);
  }
  const guasti = [];
  const piccoli = [];
  const tutti = [];
  let misurati = 0;
  for (const e of candidati) {
    if (!visibile(e)) continue;
    if (e.tagName === 'INPUT' && ['checkbox', 'radio', 'file', 'hidden'].includes(e.type)) continue;
    const s = getComputedStyle(e);
    const corpo = parseFloat(s.fontSize);
    const scritta = (e.value || e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30);
    // Mai sotto 14 px (capitolo, «Testi»): arrotondato al decimo, così 13,95 non è un guasto.
    if (corpo < 13.95) piccoli.push({ el: nome(e), testo: scritta, px: Math.round(corpo * 100) / 100 });
    const fondo = fondoDi(e);
    if (!fondo) continue;
    const testo = sopra(parse(s.color), fondo);
    const grande = corpo >= 24 || (corpo >= 18.66 && Number(s.fontWeight) >= 700);
    const r = rapporto(testo, fondo);
    misurati += 1;
    tutti.push({ el: nome(e), r: Math.round(r * 100) / 100, grande, testo: scritta, colore: s.color, fondo: `rgb(${Math.round(fondo.r)}, ${Math.round(fondo.g)}, ${Math.round(fondo.b)})`, px: Math.round(corpo * 100) / 100 });
    if (r < (grande ? 3 : 4.5)) {
      guasti.push({ el: nome(e), testo: scritta, rapporto: Math.round(r * 100) / 100, colore: s.color, fondo: `rgb(${Math.round(fondo.r)}, ${Math.round(fondo.g)}, ${Math.round(fondo.b)})` });
    }
  }
  // Il testo d'esempio dei campi vuoti (::placeholder).
  let esempi = 0;
  for (const e of radice.querySelectorAll('input[placeholder], textarea[placeholder]')) {
    if (!visibile(e) || e.value || ['checkbox', 'radio', 'file', 'hidden'].includes(e.type)) continue;
    const p = getComputedStyle(e, '::placeholder');
    const fondo = fondoDi(e);
    if (!fondo) continue;
    const c = parse(p.color);
    c.a *= Number(p.opacity);
    const r = rapporto(sopra(c, fondo), fondo);
    esempi += 1;
    tutti.push({ el: `${nome(e)} (testo d'esempio)`, r: Math.round(r * 100) / 100, grande: false, testo: String(e.getAttribute('placeholder')).slice(0, 28), colore: p.color, fondo: `rgb(${Math.round(fondo.r)}, ${Math.round(fondo.g)}, ${Math.round(fondo.b)})`, px: Math.round(parseFloat(p.fontSize) * 100) / 100 });
    if (r < 4.5) guasti.push({ el: `${nome(e)} (testo d'esempio)`, testo: String(e.getAttribute('placeholder')).slice(0, 30), rapporto: Math.round(r * 100) / 100, colore: p.color, fondo: `rgb(${Math.round(fondo.r)}, ${Math.round(fondo.g)}, ${Math.round(fondo.b)})` });
  }
  return { misurati, guasti, piccoli, tutti, esempi };
};

// Zone da toccare: altezza e larghezza effettive, col margine invisibile dei
// pseudo-elementi `::after` che allargano la zona senza ingrandire il segno.
// Nessuna eccezione: nemmeno le celle del calendario di «Bolle inviate».
const SCANSIONE_ZONE = () => {
  const SEL = 'a[href], button, select, summary, textarea, label.btn, [role="radio"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"])';
  const nome = e => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.className && typeof e.className === 'string' ? `.${e.className.trim().split(/\s+/).join('.')}` : ''}`;
  const piccoli = [];
  const tutti = [];
  let contati = 0;
  // Il controllo dei bordi scorre fino a ogni comando: alla fine tutto torna dov'era, se no misura diverso chi viene dopo.
  const scorse = [...document.querySelectorAll('*')].filter(x => x.scrollHeight > x.clientHeight || x.scrollWidth > x.clientWidth).map(x => [x, x.scrollTop, x.scrollLeft]);
  for (const e of document.querySelectorAll(SEL)) {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    if (r.width === 0 || r.height === 0 || s.visibility === 'hidden') continue;
    if (e.closest('.nascosto')) continue;
    const dopo = getComputedStyle(e, '::after');
    let h = r.height;
    let w = r.width;
    if (dopo.content !== 'none' && dopo.position === 'absolute') {
      const t = parseFloat(dopo.top);
      const b = parseFloat(dopo.bottom);
      const l = parseFloat(dopo.left);
      const d = parseFloat(dopo.right);
      if (Number.isFinite(t) && Number.isFinite(b)) h = r.height - t - b;
      if (Number.isFinite(l) && Number.isFinite(d)) w = r.width - l - d;
    }
    // Un margine invisibile che un genitore ritaglia (overflow) non è una zona
    // da toccare: si guarda chi risponde davvero ai bordi dell'estensione.
    // Un contenuto fermo (`inert`, mentre si dispone la pagina) non risponde a nessun tocco: i bordi non si provano.
    let tagliata = false;
    if (dopo.content !== 'none' && dopo.position === 'absolute' && !e.closest('[inert]')) {
      e.scrollIntoView({ block: 'center' });
      const q = e.getBoundingClientRect();
      const x0 = q.left + parseFloat(dopo.left);
      const y0 = q.top + parseFloat(dopo.top);
      const x1 = q.right - parseFloat(dopo.right);
      const y1 = q.bottom - parseFloat(dopo.bottom);
      if ([x0, y0, x1, y1].every(Number.isFinite)) {
        const punti = [[(x0 + x1) / 2, y0 + 2], [(x0 + x1) / 2, y1 - 2], [x0 + 2, (y0 + y1) / 2], [x1 - 2, (y0 + y1) / 2]];
        for (const [px, py] of punti) {
          if (px < 0 || py < 0 || px > innerWidth || py > innerHeight) continue;
          const sopra = document.elementFromPoint(px, py);
          if (!(sopra === e || e.contains(sopra))) tagliata = true;
        }
      }
    }
    contati += 1;
    const scritta = (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 24);
    tutti.push({ el: nome(e), testo: scritta, h: Math.round(h), w: Math.round(w), vis: Math.round(r.height) });
    if (tagliata) piccoli.push({ el: nome(e), testo: scritta, h: Math.round(h), w: Math.round(w), tagliata: true });
    // Le celle del calendario di «Bolle inviate»: alte 56 come ogni zona, larghe
    // quanto la colonna (sette colonne e sei spazi da 8 px: 41 px a 390, 36 a 360).
    // Dichiarato nel capitolo dal Designer: l'altezza è la regola, la larghezza no.
    const cella = e.classList.contains('bolle-giorno-cella');
    if (Math.round(h) < 56 || (cella ? Math.round(w) < 36 : (r.width < 56 && Math.round(w) < 56))) piccoli.push({ el: nome(e), testo: scritta, h: Math.round(h), w: Math.round(w) });
  }
  for (const [x, su, lato] of scorse) { x.scrollTop = su; x.scrollLeft = lato; }
  return { contati, piccoli, tutti };
};

// Due cose da toccare affiancate o una sopra l'altra stanno a 8 px (capitolo,
// «Spaziature»). Si guardano i pulsanti, le celle del calendario e le voci del
// selettore del tema: coppie che si toccano o distano meno di 8 px.
const SCANSIONE_DISTANZE = () => {
  const SEL = '.btn, .bolle-giorno-cella, [role="radio"]';
  const nome = e => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.className && typeof e.className === 'string' ? `.${e.className.trim().split(/\s+/).join('.')}` : ''}`;
  const elementi = [...document.querySelectorAll(SEL)].filter(e => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && !e.closest('.nascosto') && getComputedStyle(e).visibility !== 'hidden';
  });
  const strette = [];
  let coppie = 0;
  for (let i = 0; i < elementi.length; i += 1) {
    for (let j = i + 1; j < elementi.length; j += 1) {
      const a = elementi[i];
      const b = elementi[j];
      if (a.contains(b) || b.contains(a)) continue;
      // La barra fissa e il contenuto della pagina si sovrappongono a pagina non
      // scorsa: non sono vicini, uno passa sotto l'altro.
      if (Boolean(a.closest('.barra-comandi')) !== Boolean(b.closest('.barra-comandi'))) continue;
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const sovrapposizioneX = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const sovrapposizioneY = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      const vuotoY = Math.max(rb.top - ra.bottom, ra.top - rb.bottom);
      const vuotoX = Math.max(rb.left - ra.right, ra.left - rb.right);
      let distanza = null;
      if (sovrapposizioneX > 1 && vuotoY > -0.5) distanza = vuotoY;
      else if (sovrapposizioneY > 1 && vuotoX > -0.5) distanza = vuotoX;
      if (distanza === null) continue;
      coppie += 1;
      if (distanza < 7.9) {
        strette.push({ a: `${nome(a)} «${(a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 18)}»`, b: `${nome(b)} «${(b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 18)}»`, px: Math.round(distanza * 10) / 10 });
      }
    }
  }
  return { coppie, strette };
};

// Le righe delle pagine «Fornitore» e «Commessa» (0.85.0): per ognuna quante linee di testo ha, se il «·» resta in
// fondo a una linea, se la pillola sta sotto il titolo o accanto, se da sola su una linea non parte da sinistra (`storta`) o aveva posto accanto al titolo (`scesa`), e se la coda («e altri 2») si legge intera.
const SCANSIONE_RIGHE = () => [...document.querySelectorAll('.pu-riga')].map(riga => {
  const testi = riga.querySelector('.pu-testi');
  const rettangoli = [];
  const giro = document.createTreeWalker(testi, NodeFilter.SHOW_TEXT);
  while (giro.nextNode()) {
    if (!giro.currentNode.textContent.trim() || giro.currentNode.parentElement.matches('.pu-punto')) continue;
    const r = document.createRange();
    r.selectNodeContents(giro.currentNode);
    rettangoli.push(...[...r.getClientRects()].filter(x => x.width > 1));
  }
  const centri = rettangoli.map(r => (r.top + r.bottom) / 2).sort((a, b) => a - b);
  const linee = centri.filter((c, i) => i === 0 || c - centri[i - 1] > 8).length;
  const sinistra = testi.getBoundingClientRect().left;
  // Un «·» in vista ha il suo pezzo sulla stessa linea, subito dopo.
  const appesi = [...testi.querySelectorAll('.pu-punto')].filter(p => {
    const a = p.getBoundingClientRect();
    if (a.right <= sinistra + 1) return false;
    const r = document.createRange();
    r.selectNodeContents(p.parentElement);
    const b = [...r.getClientRects()].filter(x => x.left >= a.right - 1 && Math.abs((x.top + x.bottom - a.top - a.bottom) / 2) < 8);
    return b.length === 0;
  }).length;
  const pillola = riga.querySelector('.pu-pillola');
  const uno = riga.querySelector('.pu-uno .pu-pezzo').getBoundingClientRect();
  const p = pillola && pillola.getBoundingClientRect();
  const sola = p && [...riga.querySelectorAll('.pu-uno .pu-pezzo')].every(x => { const q = x.getBoundingClientRect(); return q.bottom <= p.top + 1 || q.top >= p.bottom - 1; });
  // Quanto è largo davvero l'ultimo pezzo del titolo: la sua scatola può arrivare fino in fondo.
  const ultimo = document.createRange();
  ultimo.selectNodeContents([...riga.querySelectorAll('.pu-uno .pu-pezzo')].pop());
  const destra = Math.max(...[...ultimo.getClientRects()].filter(x => x.width > 1).map(x => x.right));
  const scesa = Boolean(sola) && riga.matches('.pu-ordine') && destra + 14 + p.width <= testi.getBoundingClientRect().right;
  const fine = riga.querySelector('.pu-fine');
  const f = fine && fine.getBoundingClientRect();
  return {
    riquadro: (riga.closest('[data-riquadro]') || { dataset: {} }).dataset.riquadro || '',
    linee,
    appesi,
    scesa,
    storta: Boolean(sola) && Math.abs(p.left - sinistra) > 2,
    sotto: pillola ? pillola.getBoundingClientRect().top >= uno.bottom - 1 : null,
    codaIntera: !fine || (f.right <= testi.getBoundingClientRect().right + 1 && fine.scrollWidth <= Math.ceil(f.width) + 1),
    testo: riga.innerText.replace(/\s+/g, ' ').slice(0, 70),
  };
});

module.exports = { SCANSIONE_TESTI, SCANSIONE_ZONE, SCANSIONE_DISTANZE, SCANSIONE_RIGHE };
